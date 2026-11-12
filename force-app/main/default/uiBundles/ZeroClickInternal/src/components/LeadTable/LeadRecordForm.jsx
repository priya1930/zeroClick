import { useEffect, useRef, useState } from "react";
import { AlertCircle, LoaderCircle, X } from "lucide-react";
import { uiApiRequest } from "../../api/salesforce";
import { useAnimatedClose } from "../../hooks/useAnimatedClose";
import "./LeadRecordForm.css";

const MASTER_RECORD_TYPE_ID = "012000000000000AAA";

// The org's Lead page layouts have no financial section, so the form adds one with these fields
// (labels, types and picklist values still come from Salesforce). Fields missing from the org or
// not editable by the user are skipped; any already on the layout move here instead of repeating.
const FINANCIAL_SECTION_HEADING = "Financial Details";
const FINANCIAL_FIELDS = ["AnnualRevenue", "Funding_Stage__c", "Funding_Amount__c", "Funding_Date__c", "Funding__c"];
const NUMBER_TYPES = new Set(["Int", "Long", "Double", "Currency", "Percent"]);

// The Create form's layout and picklists rarely change, so they are kept for a few minutes:
// opening the form again (or after the Actions menu prefetched it) needs no Salesforce call.
const CREATE_FORM_CACHE_MS = 5 * 60 * 1000;
let createFormCache = null;
const picklistCache = new Map();

function loadPicklists(recordTypeId) {
  let request = picklistCache.get(recordTypeId);
  if (!request) {
    request = uiApiRequest(
      `ui-api/object-info/Lead/picklist-values/${encodeURIComponent(recordTypeId)}`,
      "GET"
    ).then((data) => data.picklistFieldValues ?? {});
    picklistCache.set(recordTypeId, request);
    request.catch(() => picklistCache.delete(recordTypeId));
  }
  return request;
}

async function loadCreateForm() {
  const data = await uiApiRequest("ui-api/record-defaults/create/Lead", "GET");
  const objectInfo = data.objectInfos?.Lead;
  const recordTypeId = data.record?.recordTypeId ?? objectInfo?.defaultRecordTypeId ?? MASTER_RECORD_TYPE_ID;
  const picklists = await loadPicklists(recordTypeId);
  return { layout: data.layout, objectInfo, record: data.record, picklists };
}

/** Starts loading the Create Lead form in the background (safe to call often). */
export function prefetchLeadForm() {
  if (!createFormCache || Date.now() - createFormCache.at > CREATE_FORM_CACHE_MS) {
    const request = loadCreateForm();
    createFormCache = { request, at: Date.now() };
    request.catch(() => {
      if (createFormCache?.request === request) createFormCache = null;
    });
  }
  return createFormCache.request;
}

// Same layout the standard New/Edit Lead page uses, so the form follows the org's page layout.
async function loadLeadLayout(recordId) {
  if (!recordId) return prefetchLeadForm();
  const [data, financial] = await Promise.all([
    uiApiRequest(`ui-api/record-ui/${encodeURIComponent(recordId)}?modes=Edit&layoutTypes=Full`, "GET"),
    uiApiRequest(
      `ui-api/records/${encodeURIComponent(recordId)}?optionalFields=${FINANCIAL_FIELDS.map((field) => `Lead.${field}`).join(",")}`,
      "GET"
    ).catch(() => null),
  ]);
  const layoutRecord = data.records?.[recordId];
  const record = layoutRecord && {
    ...layoutRecord,
    fields: { ...(financial?.fields ?? {}), ...layoutRecord.fields },
  };
  const layouts = data.layouts?.Lead ?? {};
  const layout =
    layouts[record?.recordTypeId ?? MASTER_RECORD_TYPE_ID]?.Full?.Edit ??
    Object.values(layouts)[0]?.Full?.Edit;
  const objectInfo = data.objectInfos?.Lead;
  const picklists = await loadPicklists(record?.recordTypeId ?? objectInfo?.defaultRecordTypeId ?? MASTER_RECORD_TYPE_ID);
  return { layout, objectInfo, record, picklists };
}

// ---------- Validation ----------

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[\d\s().\-/]+((ext\.?|x)\s*\d+)?$/i;
const URL_PATTERN = /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i;

function isEmptyValue(fieldInfo, value) {
  if (fieldInfo.dataType === "Boolean") return false;
  if (fieldInfo.dataType === "MultiPicklist") return !value?.length;
  return String(value ?? "").trim() === "";
}

/** The problem with one field's value, or "" when it is fine. */
function validateField(field, value) {
  const { fieldInfo, required, label } = field;
  if (isEmptyValue(fieldInfo, value)) return required ? `${label} is required.` : "";
  if (fieldInfo.dataType === "Boolean" || fieldInfo.dataType === "MultiPicklist") return "";

  const text = String(value).trim();
  if (fieldInfo.length && text.length > fieldInfo.length) {
    return `${label} can be at most ${fieldInfo.length} characters (now ${text.length}).`;
  }
  switch (fieldInfo.dataType) {
    case "Email":
      return EMAIL_PATTERN.test(text) ? "" : "Enter a valid email address, like name@company.com.";
    case "Phone": {
      const digits = text.replace(/\D/g, "").length;
      return PHONE_PATTERN.test(text) && digits >= 6 && digits <= 20
        ? ""
        : "Enter a valid phone number (digits, spaces, + ( ) - only).";
    }
    case "Url":
      return URL_PATTERN.test(text) ? "" : "Enter a valid web address, like www.company.com.";
    case "Date":
    case "DateTime":
      return Number.isNaN(new Date(text).getTime()) ? `Enter a valid date for ${label}.` : "";
    default:
      break;
  }
  if (NUMBER_TYPES.has(fieldInfo.dataType)) {
    const number = Number(text);
    if (!Number.isFinite(number)) return `${label} must be a number.`;
    if ((fieldInfo.dataType === "Int" || fieldInfo.dataType === "Long") && !Number.isInteger(number)) {
      return `${label} must be a whole number.`;
    }
    const integerDigits = (fieldInfo.precision ?? 0) - (fieldInfo.scale ?? 0);
    if (integerDigits > 0 && Math.trunc(Math.abs(number)).toString().length > integerDigits) {
      return `${label} is too large (up to ${integerDigits} digits before the decimal point).`;
    }
  }
  return "";
}

// Salesforce error codes in plain words; anything else shows Salesforce's own message.
function friendlyError(code, message) {
  switch (code) {
    case "DUPLICATES_DETECTED":
      return `This Lead looks like a duplicate of an existing record. ${message ?? ""}`.trim();
    case "INSUFFICIENT_ACCESS":
    case "INSUFFICIENT_ACCESS_OR_READONLY":
    case "INSUFFICIENT_ACCESS_ON_CROSS_REFERENCE_ENTITY":
      return "You don't have permission to save this Lead. Ask your Salesforce admin for access.";
    case "INVALID_SESSION_ID":
      return "Your Salesforce session has expired. Refresh the page and sign in again.";
    default:
      return message ?? "";
  }
}

/** Splits a failed save into messages for individual fields and messages for the whole form. */
function readSaveError(cause, knownFields) {
  const fieldErrors = {};
  const messages = [];
  if (!cause?.status) {
    // fetch() itself failed: offline, VPN, or Salesforce unreachable.
    messages.push(cause instanceof TypeError
      ? "Can't reach Salesforce. Check your connection and try again."
      : cause instanceof Error ? cause.message : "Unable to save the Lead. Please try again.");
    return { fieldErrors, messages };
  }
  if (cause.status === 401) {
    messages.push("Your Salesforce session has expired. Refresh the page and sign in again.");
    return { fieldErrors, messages };
  }
  const items = Array.isArray(cause.body) ? cause.body : cause.body ? [cause.body] : [];
  items.forEach((item) => {
    const output = item?.output;
    Object.entries(output?.fieldErrors ?? {}).forEach(([apiName, errors]) => {
      const text = errors.map((error) => friendlyError(error.errorCode, error.message)).filter(Boolean).join(" ");
      if (!text) return;
      if (knownFields.has(apiName)) fieldErrors[apiName] = text;
      else messages.push(text);
    });
    (output?.errors ?? []).forEach((error) => messages.push(friendlyError(error.errorCode, error.message)));
    if (!output || (!output.errors?.length && !Object.keys(output.fieldErrors ?? {}).length)) {
      messages.push(friendlyError(item?.errorCode, item?.message));
    }
  });
  const unique = [...new Set(messages.filter(Boolean))];
  if (!unique.length && !Object.keys(fieldErrors).length) {
    unique.push(cause.message || "Unable to save the Lead. Please try again.");
  }
  return { fieldErrors, messages: unique };
}

function pad(number) {
  return String(number).padStart(2, "0");
}

function toInputValue(fieldInfo, value) {
  switch (fieldInfo.dataType) {
    case "Boolean":
      return Boolean(value);
    case "MultiPicklist":
      return value ? String(value).split(";") : [];
    case "DateTime": {
      if (!value) return "";
      const date = new Date(value);
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }
    default:
      return value === null || value === undefined ? "" : String(value);
  }
}

function toApiValue(fieldInfo, value) {
  switch (fieldInfo.dataType) {
    case "Boolean":
      return Boolean(value);
    case "MultiPicklist":
      return value.length ? value.join(";") : null;
    case "DateTime":
      return value ? new Date(value).toISOString() : null;
    default: {
      const text = typeof value === "string" ? value.trim() : value;
      if (text === "") return null;
      return NUMBER_TYPES.has(fieldInfo.dataType) ? Number(text) : text;
    }
  }
}

function readOnlyValue(fieldInfo, record) {
  const field = record?.fields?.[fieldInfo.apiName];
  if (fieldInfo.dataType === "Reference" && fieldInfo.relationshipName) {
    const name = record?.fields?.[fieldInfo.relationshipName]?.value?.fields?.Name;
    if (name) return name.displayValue ?? name.value;
  }
  if (field?.displayValue) return field.displayValue;
  if (fieldInfo.dataType === "Boolean") return field?.value ? "Yes" : "No";
  return field?.value ?? "";
}

function picklistOptions(fieldInfo, picklists, values) {
  const picklist = picklists[fieldInfo.apiName];
  if (!picklist) return [];
  if (!fieldInfo.controllerName) return picklist.values;
  const index = picklist.controllerValues?.[String(values[fieldInfo.controllerName] ?? "")];
  if (index === undefined) return [];
  return picklist.values.filter((option) => option.validFor?.includes(index));
}

function FieldInput({ field, value, onChange, onBlur, picklists, values, disabled, error }) {
  const { fieldInfo, required } = field;
  const common = {
    id: `lead-field-${fieldInfo.apiName}`,
    name: fieldInfo.apiName,
    required,
    disabled,
    onBlur,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `lead-field-${fieldInfo.apiName}-error` : undefined,
  };
  const maxLength = fieldInfo.length || undefined;

  switch (fieldInfo.dataType) {
    case "Boolean":
      return <input type="checkbox" {...common} required={false} checked={value} onChange={(event) => onChange(event.target.checked)} />;
    case "Picklist":
      return (
        <select {...common} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">--None--</option>
          {picklistOptions(fieldInfo, picklists, values).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      );
    case "MultiPicklist":
      return (
        <select
          {...common}
          multiple
          value={value}
          onChange={(event) => onChange([...event.target.selectedOptions].map((option) => option.value))}
        >
          {picklistOptions(fieldInfo, picklists, values).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      );
    case "TextArea":
      return <textarea {...common} rows={fieldInfo.length > 255 ? 4 : 2} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />;
    case "Date":
      return <input type="date" {...common} value={value} onChange={(event) => onChange(event.target.value)} />;
    case "DateTime":
      return <input type="datetime-local" {...common} value={value} onChange={(event) => onChange(event.target.value)} />;
    case "Email":
      return <input type="email" {...common} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />;
    case "Phone":
      return <input type="tel" {...common} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />;
    default:
      if (NUMBER_TYPES.has(fieldInfo.dataType)) {
        return (
          <input
            type="number"
            {...common}
            step={fieldInfo.scale > 0 ? 1 / 10 ** fieldInfo.scale : 1}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        );
      }
      return <input type="text" {...common} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />;
  }
}

export default function LeadRecordForm({ recordId, onClose, onSaved, notify }) {
  const isEdit = Boolean(recordId);
  const [sections, setSections] = useState([]);
  const [record, setRecord] = useState(null);
  const [picklists, setPicklists] = useState({});
  const [values, setValues] = useState({});
  const [initialValues, setInitialValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Blocks a second submit (double click or Enter) while a save is in flight.
  const savingRef = useRef(false);
  const [closing, requestClose] = useAnimatedClose(onClose);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !savingRef.current) requestClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [requestClose]);
  const [error, setError] = useState("");
  // Messages under individual fields, by API name.
  const [fieldErrors, setFieldErrors] = useState({});
  // After the first Save attempt, fields are re-checked as the user types.
  const [submitted, setSubmitted] = useState(false);
  const errorRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { layout, objectInfo, record: loadedRecord, picklists: picklistValues } = await loadLeadLayout(recordId);
        if (!layout || !objectInfo) throw new Error("Salesforce returned no Lead page layout.");

        const nextValues = {};
        const nextSections = layout.sections.filter((section) =>
          section.layoutRows.some((row) => row.layoutItems.some((item) =>
            item.layoutComponents.some((component) => component.componentType === "Field")
          ))
        ).map((section) => ({
          id: section.id,
          heading: section.useHeading ? section.heading : "",
          columns: section.columns || 1,
          items: section.layoutRows.flatMap((row) => row.layoutItems.map((item) => {
            const fields = item.layoutComponents
              .filter((component) => component.componentType === "Field" && objectInfo.fields[component.apiName])
              .map((component) => {
                const fieldInfo = objectInfo.fields[component.apiName];
                // Lookups stay read-only: the form has no record picker.
                const editable =
                  (isEdit ? item.editableForUpdate && fieldInfo.updateable : item.editableForNew && fieldInfo.createable) &&
                  fieldInfo.dataType !== "Reference";
                if (editable) {
                  nextValues[fieldInfo.apiName] = toInputValue(fieldInfo, loadedRecord?.fields?.[fieldInfo.apiName]?.value);
                }
                return {
                  fieldInfo,
                  editable,
                  label: (item.layoutComponents.length > 1 ? fieldInfo.label : item.label || fieldInfo.label) || fieldInfo.apiName,
                  required: editable && (fieldInfo.required || (item.required && item.layoutComponents.length === 1)),
                };
              });
            return { label: item.label, fields };
          })),
        }));

        // Financial Details: take these fields out of wherever the layout put them...
        const financialSet = new Set(FINANCIAL_FIELDS);
        const layoutFinancial = new Map();
        nextSections.forEach((section) => {
          section.items = section.items.filter((item) => {
            const financialFields = item.fields.filter(({ fieldInfo }) => financialSet.has(fieldInfo.apiName));
            if (!financialFields.length) return true;
            financialFields.forEach((field) => layoutFinancial.set(field.fieldInfo.apiName, field));
            item.fields = item.fields.filter(({ fieldInfo }) => !financialSet.has(fieldInfo.apiName));
            return item.fields.length > 0;
          });
        });
        // ...and list them together, adding the ones the layout leaves out.
        const financialItems = FINANCIAL_FIELDS.map((apiName) => {
          const existing = layoutFinancial.get(apiName);
          if (existing) return { label: existing.label, fields: [existing] };
          const fieldInfo = objectInfo.fields[apiName];
          if (!fieldInfo || !(isEdit ? fieldInfo.updateable : fieldInfo.createable)) return null;
          nextValues[apiName] = toInputValue(fieldInfo, loadedRecord?.fields?.[apiName]?.value);
          return {
            label: fieldInfo.label,
            fields: [{ fieldInfo, editable: true, label: fieldInfo.label, required: Boolean(fieldInfo.required) }],
          };
        }).filter(Boolean);

        const builtSections = nextSections.filter((section) => section.items.length > 0);
        if (financialItems.length) {
          const financialSection = { id: "zc-financial-details", heading: FINANCIAL_SECTION_HEADING, columns: 2, items: financialItems };
          // Right after "Additional Information", else before "Description Information", else last.
          const additional = builtSections.findIndex(({ heading }) => /additional/i.test(heading));
          const description = builtSections.findIndex(({ heading }) => /description/i.test(heading));
          const at = additional >= 0 ? additional + 1 : description >= 0 ? description : builtSections.length;
          builtSections.splice(at, 0, financialSection);
        }

        if (!active) return;
        setSections(builtSections);
        setRecord(loadedRecord ?? null);
        setPicklists(picklistValues ?? {});
        setValues(nextValues);
        setInitialValues(nextValues);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load the Lead form.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [recordId, isEdit]);

  const editableFields = sections.flatMap((section) =>
    section.items.flatMap((item) => item.fields.filter((field) => field.editable))
  );
  const changedFields = editableFields.filter(
    ({ fieldInfo }) => JSON.stringify(values[fieldInfo.apiName]) !== JSON.stringify(initialValues[fieldInfo.apiName])
  );

  const fieldsByApiName = new Map(editableFields.map((field) => [field.fieldInfo.apiName, field]));

  function setFieldError(apiName, message) {
    setFieldErrors((current) => {
      if ((current[apiName] ?? "") === message) return current;
      const next = { ...current };
      if (message) next[apiName] = message;
      else delete next[apiName];
      return next;
    });
  }

  function setValue(apiName, value) {
    setValues((previous) => ({ ...previous, [apiName]: value }));
    // Fix-as-you-type: once a field shows an error (or after a Save attempt), re-check it live.
    const field = fieldsByApiName.get(apiName);
    if (field && (submitted || fieldErrors[apiName])) setFieldError(apiName, validateField(field, value));
  }

  // Leaving a field checks its format (empty required fields are reported on Save).
  function handleBlur(field) {
    const value = values[field.fieldInfo.apiName];
    if (!submitted && isEmptyValue(field.fieldInfo, value)) return;
    setFieldError(field.fieldInfo.apiName, validateField(field, value));
  }

  function focusField(apiName) {
    window.requestAnimationFrame(() => {
      const input = document.getElementById(`lead-field-${apiName}`);
      input?.scrollIntoView({ block: "center", behavior: "smooth" });
      input?.focus({ preventScroll: true });
    });
  }

  function showFormError(message) {
    setError(message);
    window.requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingRef.current) return;
    setSubmitted(true);
    setError("");

    // Check every field before calling Salesforce.
    const problems = {};
    for (const field of editableFields) {
      const message = validateField(field, values[field.fieldInfo.apiName]);
      if (message) problems[field.fieldInfo.apiName] = message;
    }
    setFieldErrors(problems);
    const invalid = Object.keys(problems);
    if (invalid.length) {
      showFormError(invalid.length === 1
        ? "Please fix the highlighted field."
        : `Please fix the ${invalid.length} highlighted fields.`);
      focusField(invalid[0]);
      return;
    }

    savingRef.current = true;
    setSaving(true);

    // Edit sends only what changed; Create sends every filled-in field.
    const fields = {};
    for (const { fieldInfo } of isEdit ? changedFields : editableFields) {
      const value = toApiValue(fieldInfo, values[fieldInfo.apiName]);
      if (isEdit || value !== null) fields[fieldInfo.apiName] = value;
    }

    try {
      let savedId = recordId;
      if (isEdit) {
        await uiApiRequest(`ui-api/records/${encodeURIComponent(recordId)}`, "PATCH", { fields });
      } else {
        const created = await uiApiRequest("ui-api/records", "POST", { apiName: "Lead", fields });
        savedId = created?.id;
      }
      notify(isEdit ? "Lead updated successfully." : "Lead created successfully.", "success");
      onSaved?.(savedId);
      requestClose();
    } catch (cause) {
      const { fieldErrors: serverFieldErrors, messages } = readSaveError(cause, fieldsByApiName);
      setFieldErrors(serverFieldErrors);
      const firstField = Object.keys(serverFieldErrors)[0];
      showFormError(messages.join(" ") || "Please fix the highlighted fields.");
      if (firstField) focusField(firstField);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className={`lead-action-backdrop${closing ? " is-closing" : ""}`} role="presentation">
      <section
        className="lead-action-dialog lead-record-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-record-title"
      >
        <header className="lead-action-dialog-header">
          <div>
            <h2 id="lead-record-title">{isEdit ? "Edit Lead" : "Create New Lead"}</h2>
            <p>{isEdit ? "Update the Lead information below." : "Enter the Lead information below."}</p>
          </div>
          <button
            type="button"
            className="lead-action-close"
            onClick={requestClose}
            disabled={saving}
            aria-label="Close Lead form"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} aria-busy={saving} noValidate>
          <div className="lead-action-dialog-body">
            {error && (
              <div className="lead-record-error" role="alert" ref={errorRef}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {loading && (
              <p role="status" className="lead-record-loading">
                <LoaderCircle size={16} className="lead-action-spinner" aria-hidden="true" />
                Loading Lead form...
              </p>
            )}

            {sections.map((section, sectionIndex) => (
              <section key={section.id ?? sectionIndex} className="lead-record-section">
                {section.heading && <h3>{section.heading}</h3>}
                <div className="lead-record-grid" style={{ "--lead-record-columns": section.columns }}>
                  {section.items.map((item, index) => {
                    if (!item.fields.length) return <div key={index} aria-hidden="true" />;
                    // Read-only pairs such as "Created By" (user + date) read as one line, like the standard page.
                    if (item.fields.length > 1 && item.fields.every((field) => !field.editable)) {
                      const text = item.fields.map(({ fieldInfo }) => readOnlyValue(fieldInfo, record)).filter(Boolean).join(", ");
                      return (
                        <div key={index} className="lead-field-label">
                          <span>{item.label}</span>
                          <span className="lead-record-readonly">{text || "—"}</span>
                        </div>
                      );
                    }
                    const compound = item.fields.length > 1;
                    const content = item.fields.map((field) => {
                      const { fieldInfo } = field;
                      const label = compound ? fieldInfo.label : item.label || fieldInfo.label;
                      if (!field.editable) {
                        return (
                          <div key={fieldInfo.apiName} className="lead-field-label">
                            <span>{label}</span>
                            <span className="lead-record-readonly">{readOnlyValue(fieldInfo, record) || "—"}</span>
                          </div>
                        );
                      }
                      const fieldError = fieldErrors[fieldInfo.apiName];
                      return (
                        <label
                          key={fieldInfo.apiName}
                          className={`lead-field-label${fieldInfo.dataType === "Boolean" ? " is-checkbox" : ""}${fieldError ? " is-invalid" : ""}`}
                          htmlFor={`lead-field-${fieldInfo.apiName}`}
                        >
                          <span>
                            {field.required && <abbr className="lead-record-required" title="required">*</abbr>}
                            {label}
                          </span>
                          <FieldInput
                            field={field}
                            value={values[fieldInfo.apiName]}
                            onChange={(value) => setValue(fieldInfo.apiName, value)}
                            onBlur={() => handleBlur(field)}
                            picklists={picklists}
                            values={values}
                            disabled={saving}
                            error={fieldError}
                          />
                          {fieldError && (
                            <span id={`lead-field-${fieldInfo.apiName}-error`} className="lead-field-error">
                              {fieldError}
                            </span>
                          )}
                        </label>
                      );
                    });
                    return compound ? (
                      <fieldset key={index} className="lead-record-group">
                        <legend>{item.label}</legend>
                        {content}
                      </fieldset>
                    ) : (
                      <div key={index}>{content}</div>
                    );
                  })}
                </div>
              </section>
            ))}

          </div>

          <footer className="lead-action-dialog-footer">
            <button type="button" className="lead-action-secondary" onClick={requestClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              className="lead-action-primary"
              disabled={saving || loading || !sections.length || (isEdit && !changedFields.length)}
            >
              {saving && <LoaderCircle size={16} className="lead-action-spinner" aria-hidden="true" />}
              {saving ? (isEdit ? "Saving changes..." : "Saving Lead...") : isEdit ? "Save changes" : "Save"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
