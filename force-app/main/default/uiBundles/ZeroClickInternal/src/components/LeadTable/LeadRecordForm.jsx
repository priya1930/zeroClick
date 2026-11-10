import { useEffect, useRef, useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import { uiApiRequest } from "../../api/salesforce";
import { useAnimatedClose } from "../../hooks/useAnimatedClose";
import "./LeadRecordForm.css";

const MASTER_RECORD_TYPE_ID = "012000000000000AAA";
const NUMBER_TYPES = new Set(["Int", "Long", "Double", "Currency", "Percent"]);

// Same layout the standard New/Edit Lead page uses, so the form follows the org's page layout.
async function loadLeadLayout(recordId) {
  if (recordId) {
    const data = await uiApiRequest(
      `ui-api/record-ui/${encodeURIComponent(recordId)}?modes=Edit&layoutTypes=Full`,
      "GET"
    );
    const record = data.records?.[recordId];
    const layouts = data.layouts?.Lead ?? {};
    const layout =
      layouts[record?.recordTypeId ?? MASTER_RECORD_TYPE_ID]?.Full?.Edit ??
      Object.values(layouts)[0]?.Full?.Edit;
    return { layout, objectInfo: data.objectInfos?.Lead, record };
  }
  const data = await uiApiRequest("ui-api/record-defaults/create/Lead", "GET");
  return { layout: data.layout, objectInfo: data.objectInfos?.Lead, record: data.record };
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
    default:
      if (value === "") return null;
      return NUMBER_TYPES.has(fieldInfo.dataType) ? Number(value) : value;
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

function FieldInput({ field, value, onChange, picklists, values, disabled }) {
  const { fieldInfo, required } = field;
  const common = { id: `lead-field-${fieldInfo.apiName}`, name: fieldInfo.apiName, required, disabled };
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

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { layout, objectInfo, record: loadedRecord } = await loadLeadLayout(recordId);
        if (!layout || !objectInfo) throw new Error("Salesforce returned no Lead page layout.");

        const recordTypeId = loadedRecord?.recordTypeId ?? objectInfo.defaultRecordTypeId ?? MASTER_RECORD_TYPE_ID;
        const picklistData = await uiApiRequest(
          `ui-api/object-info/Lead/picklist-values/${encodeURIComponent(recordTypeId)}`,
          "GET"
        );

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
                  required: editable && (fieldInfo.required || (item.required && item.layoutComponents.length === 1)),
                };
              });
            return { label: item.label, fields };
          })),
        }));

        if (!active) return;
        setSections(nextSections);
        setRecord(loadedRecord ?? null);
        setPicklists(picklistData.picklistFieldValues ?? {});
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

  function setValue(apiName, value) {
    setValues((previous) => ({ ...previous, [apiName]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");

    // Edit sends only what changed; Create sends every filled-in field.
    const fields = {};
    for (const { fieldInfo } of isEdit ? changedFields : editableFields) {
      const value = toApiValue(fieldInfo, values[fieldInfo.apiName]);
      if (isEdit || value !== null) fields[fieldInfo.apiName] = value;
    }

    try {
      if (isEdit) {
        await uiApiRequest(`ui-api/records/${encodeURIComponent(recordId)}`, "PATCH", { fields });
      } else {
        await uiApiRequest("ui-api/records", "POST", { apiName: "Lead", fields });
      }
      notify(isEdit ? "Lead updated successfully." : "Lead created successfully.", "success");
      onSaved?.();
      requestClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save the Lead. Please try again.");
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

        <form onSubmit={handleSubmit} aria-busy={saving}>
          <div className="lead-action-dialog-body">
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
                      return (
                        <label
                          key={fieldInfo.apiName}
                          className={`lead-field-label${fieldInfo.dataType === "Boolean" ? " is-checkbox" : ""}`}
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
                            picklists={picklists}
                            values={values}
                            disabled={saving}
                          />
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

            {error && (
              <p className="lead-action-error" role="alert">
                {error}
              </p>
            )}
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
