import { useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import { getFieldErrors } from "../../api/salesforce";
import {
  LEAD_FORM_FIELDS,
  createLead,
  getLeadObjectInfo,
  getLeadPicklists,
  getLeadRecord,
  isConflictError,
  updateLead,
} from "../../api/leadRecords";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NUMBER_TYPES = new Set(["Int", "Double", "Currency", "Percent", "Long"]);
const WIDE_TYPES = new Set(["TextArea"]);

function toInputValue(value) {
  return value === null || value === undefined ? "" : String(value);
}

function toSalesforceValue(field, value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  if (NUMBER_TYPES.has(field.dataType)) return Number(trimmed);
  return trimmed;
}

function validate(fields, values) {
  const errors = {};
  for (const field of fields) {
    const value = String(values[field.apiName] ?? "").trim();
    if (field.required && !value) {
      errors[field.apiName] = `${field.label} is required.`;
      continue;
    }
    if (!value) continue;
    if (field.length && value.length > field.length) {
      errors[field.apiName] = `${field.label} must be ${field.length} characters or fewer.`;
    } else if (field.dataType === "Email" && !EMAIL_PATTERN.test(value)) {
      errors[field.apiName] = "Enter a valid email address.";
    } else if (NUMBER_TYPES.has(field.dataType) && !Number.isFinite(Number(value))) {
      errors[field.apiName] = `${field.label} must be a number.`;
    } else if (field.dataType === "Int" && !Number.isInteger(Number(value))) {
      errors[field.apiName] = `${field.label} must be a whole number.`;
    } else if (field.dataType === "Url" && /\s/.test(value)) {
      errors[field.apiName] = "Enter a valid website address.";
    }
  }
  return errors;
}

/**
 * Create (no leadId) or edit (leadId) a Lead through UI API. Fields, labels,
 * required flags, lengths and picklist values come from the Lead object-info,
 * so field-level security and record-type picklists match Salesforce.
 */
export default function LeadFormDialog({ leadId = "", onClose, onSaved, notify }) {
  const isEdit = Boolean(leadId);
  const [fields, setFields] = useState([]);
  const [picklists, setPicklists] = useState({});
  const [values, setValues] = useState({});
  const [initialValues, setInitialValues] = useState({});
  const [lastModifiedDate, setLastModifiedDate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const firstInputRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const objectInfo = await getLeadObjectInfo();
        if (isEdit ? !objectInfo.updateable : !objectInfo.createable) {
          throw new Error(`You do not have permission to ${isEdit ? "edit" : "create"} Leads.`);
        }

        const record = isEdit ? await getLeadRecord(leadId, LEAD_FORM_FIELDS) : null;
        const recordTypeId = record?.recordTypeId || objectInfo.defaultRecordTypeId;
        const lists = recordTypeId ? await getLeadPicklists(recordTypeId) : {};
        const formFields = LEAD_FORM_FIELDS
          .map((apiName) => objectInfo.fields[apiName])
          .filter((field) => field && (isEdit ? field.updateable : field.createable));

        const startValues = Object.fromEntries(formFields.map((field) => [
          field.apiName,
          record
            ? toInputValue(record.fields[field.apiName])
            : toInputValue(lists[field.apiName]?.defaultValue),
        ]));

        if (!active) return;
        setFields(formFields);
        setPicklists(lists);
        setValues(startValues);
        setInitialValues(startValues);
        setLastModifiedDate(record?.lastModifiedDate ?? null);
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error ? cause.message : "Unable to load the Lead form.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [isEdit, leadId]);

  useEffect(() => {
    if (!loading) firstInputRef.current?.focus();
  }, [loading]);

  useEffect(() => {
    function handleKey(event) {
      if (event.key === "Escape" && !saving) onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose, saving]);

  const changedFieldNames = useMemo(
    () => fields
      .map(({ apiName }) => apiName)
      .filter((apiName) => String(values[apiName] ?? "").trim() !== String(initialValues[apiName] ?? "").trim()),
    [fields, values, initialValues]
  );

  function handleChange(apiName, value) {
    setValues((current) => ({ ...current, [apiName]: value }));
    setFieldErrors((current) => {
      if (!current[apiName]) return current;
      const next = { ...current };
      delete next[apiName];
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setFormError("");

    const errors = validate(fields, values);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setFormError("Review the highlighted fields.");
      return;
    }
    if (isEdit && changedFieldNames.length === 0) {
      setFormError("No changes to save.");
      return;
    }

    const fieldsByName = Object.fromEntries(fields.map((field) => [field.apiName, field]));
    const payload = Object.fromEntries(
      (isEdit ? changedFieldNames : fields.map(({ apiName }) => apiName))
        .map((apiName) => [apiName, toSalesforceValue(fieldsByName[apiName], values[apiName])])
        .filter(([, value]) => isEdit || value !== null)
    );

    setSaving(true);
    try {
      const saved = isEdit
        ? await updateLead(leadId, payload, lastModifiedDate)
        : await createLead(payload);
      notify(isEdit ? "Lead updated successfully." : "Lead created successfully.", "success");
      onSaved(saved);
      onClose();
    } catch (cause) {
      if (isConflictError(cause)) {
        setFormError("This Lead was changed in Salesforce after you opened it. Close this form and open it again to edit the latest values.");
      } else {
        setFieldErrors(getFieldErrors(cause));
        setFormError(cause instanceof Error ? cause.message : `Unable to ${isEdit ? "update" : "create"} the Lead.`);
      }
    } finally {
      setSaving(false);
    }
  }

  function renderInput(field, index) {
    const { apiName, dataType } = field;
    const id = `lead-form-${apiName}`;
    const common = {
      id,
      name: apiName,
      value: values[apiName] ?? "",
      disabled: saving,
      "aria-invalid": Boolean(fieldErrors[apiName]),
      "aria-describedby": fieldErrors[apiName] ? `${id}-error` : undefined,
      ref: index === 0 ? firstInputRef : undefined,
      onChange: (event) => handleChange(apiName, event.target.value),
    };

    if (dataType === "Picklist") {
      const options = picklists[apiName]?.values ?? [];
      const current = values[apiName] ?? "";
      return (
        <select {...common} required={field.required}>
          {!field.required && <option value="">--None--</option>}
          {field.required && !current && <option value="">Select {field.label}</option>}
          {current && !options.some(({ value }) => value === current) && (
            <option value={current}>{current}</option>
          )}
          {options.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
        </select>
      );
    }
    if (dataType === "TextArea") {
      return <textarea {...common} rows={3} maxLength={field.length || undefined} />;
    }

    const type = dataType === "Email" ? "email"
      : dataType === "Phone" ? "tel"
        : NUMBER_TYPES.has(dataType) ? "number"
          : "text";
    return (
      <input
        {...common}
        type={type}
        inputMode={dataType === "Url" ? "url" : undefined}
        step={NUMBER_TYPES.has(dataType) ? "any" : undefined}
        maxLength={!NUMBER_TYPES.has(dataType) && field.length ? field.length : undefined}
        required={field.required}
        autoComplete="off"
      />
    );
  }

  const title = isEdit ? "Edit Lead" : "Create New Lead";

  return (
    <div
      className="lead-action-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="lead-action-dialog lead-create-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-form-title"
      >
        <header className="lead-action-dialog-header">
          <div>
            <h2 id="lead-form-title">{title}</h2>
            <p>{isEdit ? "Update the Lead information below." : "Enter the Lead information below."} Fields marked * are required.</p>
          </div>
          <button type="button" className="lead-action-close" onClick={onClose} disabled={saving} aria-label={`Close ${title} form`}>
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate>
          <div className="lead-action-dialog-body">
            {loading && (
              <p className="lead-form-state" role="status">
                <LoaderCircle size={16} className="lead-action-spinner" /> Loading {isEdit ? "Lead details" : "Lead fields"}…
              </p>
            )}
            {loadError && <p className="lead-action-error" role="alert">{loadError}</p>}

            {!loading && !loadError && (
              <div className="lead-create-form-grid">
                {fields.map((field, index) => (
                  <label
                    key={field.apiName}
                    htmlFor={`lead-form-${field.apiName}`}
                    className={`lead-field-label${WIDE_TYPES.has(field.dataType) ? " is-wide" : ""}${fieldErrors[field.apiName] ? " has-error" : ""}`}
                  >
                    <span>{field.label}{field.required ? " *" : ""}</span>
                    {renderInput(field, index)}
                    {fieldErrors[field.apiName] && (
                      <span id={`lead-form-${field.apiName}-error`} className="lead-field-error">
                        {fieldErrors[field.apiName]}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            )}

            {formError && <p className="lead-action-error lead-form-error" role="alert">{formError}</p>}
          </div>

          <footer className="lead-action-dialog-footer">
            <button type="button" className="lead-action-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="lead-action-primary" disabled={saving || loading || Boolean(loadError)}>
              {saving && <LoaderCircle size={16} className="lead-action-spinner" />}
              {saving ? "Saving Lead..." : isEdit ? "Save Changes" : "Save Lead"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
