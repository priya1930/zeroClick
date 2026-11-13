import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, LoaderCircle, Search, X } from "lucide-react";
import { uiApiRequest } from "../../api/salesforce";
import { useAnimatedClose } from "../../hooks/useAnimatedClose";
import "./LeadRecordForm.css";

const MASTER_RECORD_TYPE_ID = "012000000000000AAA";

/**
 * The form follows the org's Lead record page (Lead / Company / Technology / Financial details,
 * System information, Description, Notes), which has more fields than the classic page layout the
 * UI API returns. Only the arrangement lives here: labels, types, picklist values, defaults and
 * permissions all come from Salesforce, and a field the org doesn't have (or the user can't
 * create/edit) is left out. Layout fields not listed here still appear under "Additional Information".
 *
 * Each item is one grid cell (two columns, filled row by row); several fields in one item form a
 * group (Name, Address). editOnly items only show when editing an existing Lead.
 */
const LEAD_FORM_SECTIONS = [
  {
    heading: "Lead Details",
    items: [
      { fields: ["OwnerId"], label: "Lead Owner" },
      { fields: ["Phone"] },
      { fields: ["Salutation", "FirstName", "LastName"], label: "Name" },
      { fields: ["Status"], label: "Lead Status" },
      { fields: ["Lead_Category__c"] },
      { fields: ["LeadSource"] },
      { fields: ["Title"] },
      { fields: ["LeadScore__c"] },
      { fields: ["Email"] },
      { fields: ["Department__c"] },
      { fields: ["LinkedIn_URL__c"] },
      // { fields: ["Instagram__c"] },
      { fields: ["Decision_Maker__c"] },
    ],
  },
  {
    heading: "Company Details",
    items: [
      { fields: ["Company"] },
      { fields: ["Region__c"] },
      { fields: ["Street", "City", "State", "PostalCode", "Country"], label: "Address" },
      { fields: ["Workforce_Size__c"] },
      { fields: ["Website"] },
      { fields: ["Industry"] },
      { fields: ["NumberOfEmployees"], label: "No. of Employees" },
      { fields: ["Tags__c"] },
    ],
  },
  {
    heading: "Technology Details",
    items: [
      { fields: ["ProductInterest__c"] },
      { fields: ["AnnualRevenue"] },
      { fields: ["Technology__c"] },
    ],
  },
  {
    heading: "Financial Details",
    items: [
      { fields: ["Funding__c"] },
      { fields: ["Funding_Date__c"] },
      { fields: ["Funding_Amount__c"] },
      { fields: ["LastTransferDate"], editOnly: true },
      { fields: ["Funding_Stage__c"] },
    ],
  },
  {
    heading: "System Information",
    editOnly: true,
    items: [
      { fields: ["CreatedById"], label: "Created By" },
      { fields: ["LastModifiedById"], label: "Last Modified By" },
      { fields: ["CreatedDate"] },
      { fields: ["LastModifiedDate"] },
    ],
  },
  { heading: "Description Information", columns: 1, items: [{ fields: ["Description"] }] },
  { heading: "Notes", columns: 1, items: [{ fields: ["Sales_Agent_Notes__c"] }] },
];

const FORM_FIELD_NAMES = LEAD_FORM_SECTIONS.flatMap(({ items }) => items.flatMap(({ fields }) => fields));
// Values Edit needs beyond what the page layout returns, including the names behind lookups.
const EDIT_EXTRA_FIELDS = [
  ...FORM_FIELD_NAMES.filter((field) => !["Salutation", "FirstName", "LastName"].includes(field)),
  "Owner.Name",
  "CreatedBy.Name",
  "LastModifiedBy.Name",
];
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
      `ui-api/records/${encodeURIComponent(recordId)}?optionalFields=${EDIT_EXTRA_FIELDS.map((field) => `Lead.${field}`).join(",")}`,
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

/**
 * A multi-select picklist as a dropdown: the closed field shows the chosen values as chips; the
 * open list has a checkbox per value (and a search box when the list is long). Keyboard: Enter,
 * Space or Down opens it; arrows move; Enter/Space ticks; Escape closes (not the whole form).
 */
function MultiSelectDropdown({ id, label, options, value, onChange, onBlur, disabled, invalid, describedBy }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const searchRef = useRef(null);
  const triggerRef = useRef(null);
  const selected = Array.isArray(value) ? value : [];
  const term = query.trim().toLocaleLowerCase();
  const visible = term ? options.filter((option) => String(option.label).toLocaleLowerCase().includes(term)) : options;
  const labelFor = (optionValue) => options.find((option) => option.value === optionValue)?.label ?? optionValue;
  const listId = `${id}-listbox`;
  const searchable = options.length > 7;

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  // Opening focuses the search box (or the list) and brings the whole list into view.
  useEffect(() => {
    if (!open) return;
    (searchRef.current ?? listRef.current)?.focus({ preventScroll: true });
    listRef.current?.parentElement?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function openList() {
    if (disabled) return;
    setQuery("");
    setActiveIndex(Math.max(0, options.findIndex((option) => selected.includes(option.value))));
    setOpen(true);
  }

  function close(focusTrigger) {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }

  function toggle(optionValue) {
    onChange(selected.includes(optionValue)
      ? selected.filter((item) => item !== optionValue)
      : [...selected, optionValue]);
  }

  function handleKeyDown(event) {
    if (!open) {
      if (["ArrowDown", "Enter", " "].includes(event.key) && event.target === triggerRef.current) {
        event.preventDefault();
        openList();
      }
      return;
    }
    if (event.key === "Escape") {
      // Close just this list, not the Lead form around it.
      event.preventDefault();
      event.nativeEvent.stopPropagation();
      close(true);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, visible.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" || (event.key === " " && event.target !== searchRef.current)) {
      event.preventDefault();
      if (visible[activeIndex]) toggle(visible[activeIndex].value);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div
      className={`lead-multiselect${open ? " is-open" : ""}${invalid ? " is-invalid" : ""}`}
      ref={rootRef}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (rootRef.current?.contains(event.relatedTarget)) return;
        setOpen(false);
        onBlur?.();
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="lead-multiselect-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close(false) : openList())}
      >
        <span className="lead-multiselect-value">
          {selected.length === 0 && <span className="lead-multiselect-placeholder">Select {label}…</span>}
          {selected.map((item) => (
            <span key={item} className="lead-multiselect-chip">
              {labelFor(item)}
              {!disabled && (
                <span
                  className="lead-multiselect-chip-remove"
                  role="presentation"
                  title={`Remove ${labelFor(item)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    toggle(item);
                  }}
                >
                  <X size={11} strokeWidth={2.6} aria-hidden="true" />
                </span>
              )}
            </span>
          ))}
        </span>
        <ChevronDown size={16} className="lead-multiselect-caret" aria-hidden="true" />
      </button>

      {open && (
        // preventDefault: this sits inside the field's <label>, whose click would re-toggle the button.
        <div className="lead-multiselect-popup" onClick={(event) => event.preventDefault()}>
          {searchable && (
            <label className="lead-multiselect-search">
              <Search size={14} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                placeholder={`Search ${label}`}
                aria-label={`Search ${label}`}
                aria-controls={listId}
                aria-activedescendant={visible[activeIndex] ? `${listId}-${activeIndex}` : undefined}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
              />
            </label>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            aria-label={label}
            tabIndex={-1}
            aria-activedescendant={visible[activeIndex] ? `${listId}-${activeIndex}` : undefined}
            className="lead-multiselect-list"
          >
            {visible.map((option, index) => {
              const isSelected = selected.includes(option.value);
              return (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`${isSelected ? "is-selected" : ""}${index === activeIndex ? " is-active" : ""}`}
                  onPointerEnter={() => setActiveIndex(index)}
                  onClick={() => toggle(option.value)}
                >
                  <span className="lead-multiselect-check" aria-hidden="true">{isSelected && <Check size={12} strokeWidth={3} />}</span>
                  {option.label}
                </li>
              );
            })}
            {visible.length === 0 && <li className="lead-multiselect-empty" role="presentation">No matches for “{query.trim()}”.</li>}
          </ul>
          <div className="lead-multiselect-footer">
            <span>{selected.length ? `${selected.length} selected` : "None selected"}</span>
            <span className="lead-multiselect-actions">
              {selected.length > 0 && (
                <button type="button" onClick={() => onChange([])}>Clear</button>
              )}
              <button type="button" className="is-primary" onClick={() => close(true)}>Done</button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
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
        <MultiSelectDropdown
          id={common.id}
          label={field.label}
          options={picklistOptions(fieldInfo, picklists, values)}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
          invalid={Boolean(error)}
          describedBy={common["aria-describedby"]}
        />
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

        // What the page layout says about each field: its label, whether it is editable here and
        // whether the layout makes it required.
        const layoutFields = new Map();
        const layoutItems = [];
        layout.sections.forEach((section) => section.layoutRows.forEach((row) => row.layoutItems.forEach((item) => {
          const components = item.layoutComponents.filter((component) => component.componentType === "Field" && objectInfo.fields[component.apiName]);
          if (!components.length) return;
          layoutItems.push({ item, components });
          components.forEach((component) => layoutFields.set(component.apiName, {
            label: components.length === 1 ? item.label : "",
            editable: isEdit ? item.editableForUpdate : item.editableForNew,
            required: item.required && components.length === 1,
          }));
        })));

        function buildField(apiName, labelOverride, single) {
          const fieldInfo = objectInfo.fields[apiName];
          if (!fieldInfo) return null;
          const fromLayout = layoutFields.get(apiName);
          // Lookups stay read-only: the form has no record picker.
          const editable =
            (isEdit ? fieldInfo.updateable : fieldInfo.createable) &&
            fieldInfo.dataType !== "Reference" &&
            (fromLayout ? fromLayout.editable : true);
          if (editable) {
            nextValues[apiName] = toInputValue(fieldInfo, loadedRecord?.fields?.[apiName]?.value);
          }
          return {
            fieldInfo,
            editable,
            label: (single ? labelOverride || fromLayout?.label : "") || fieldInfo.label || apiName,
            // A checkbox is always true or false, so it is never shown as required.
            required: editable && fieldInfo.dataType !== "Boolean" && Boolean(fieldInfo.required || fromLayout?.required),
          };
        }

        const placed = new Set();
        const builtSections = LEAD_FORM_SECTIONS
          .filter((section) => isEdit || !section.editOnly)
          .map((section, sectionIndex) => ({
            id: `zc-section-${sectionIndex}`,
            heading: section.heading,
            columns: section.columns ?? 2,
            items: section.items
              .filter((item) => isEdit || !item.editOnly)
              .map((item) => {
                const single = item.fields.length === 1;
                const fields = item.fields.map((apiName) => buildField(apiName, item.label, single)).filter(Boolean);
                fields.forEach(({ fieldInfo }) => placed.add(fieldInfo.apiName));
                // Read-only cells only make sense when there is something to show.
                const shown = fields.filter((field) => field.editable || readOnlyValue(field.fieldInfo, loadedRecord));
                return { label: item.label ?? (single ? fields[0]?.label : ""), fields: shown };
              })
              .filter((item) => item.fields.length > 0),
          }))
          .filter((section) => section.items.length > 0);

        // Anything else on the org's page layout keeps its place in the form, at the end.
        const leftovers = layoutItems
          .map(({ item, components }) => {
            const fields = components
              .filter((component) => !placed.has(component.apiName))
              .map((component) => buildField(component.apiName, item.label, components.length === 1))
              .filter((field) => field && (field.editable || readOnlyValue(field.fieldInfo, loadedRecord)));
            return { label: item.label, fields };
          })
          .filter((item) => item.fields.length > 0);
        if (leftovers.length) {
          builtSections.push({ id: "zc-section-additional", heading: "Additional Information", columns: 2, items: leftovers });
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
