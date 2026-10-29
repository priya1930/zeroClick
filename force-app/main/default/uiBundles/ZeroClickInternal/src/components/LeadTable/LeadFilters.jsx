import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Filter, MapPin, RotateCcw, UserRound, UsersRound, X } from "lucide-react";
import { uiApiRequest } from "../../api/salesforce";

export { matchesRegion } from "./locationUtils";
const CompanyLocationFilter = lazy(() => import("./CompanyLocationFilter"));

const FILTERS = [
  { id: "company", label: "Company Location", icon: MapPin },
  { id: "industry", label: "Industry", icon: Filter },
  { id: "funding", label: "Revenue", icon: Filter },
  { id: "technology", label: "Technology", icon: Filter },
  { id: "people", label: "People", icon: UsersRound },
  { id: "owner", label: "Owner", icon: UserRound },
  { id: "date", label: "Date", icon: CalendarDays },
];

const DATE_PRESETS = [
  { value: "TODAY", label: "Today" },
  { value: "YESTERDAY", label: "Yesterday" },
  { value: "LAST_WEEK", label: "Last Week" },
  { value: "THIS_MONTH", label: "This Month" },
  { value: "LAST_MONTH", label: "Last Month" },
  { value: "THIS_YEAR", label: "This Year" },
  { value: "LAST_YEAR", label: "Last Year" },
];

const REGION_OPTIONS = [
  "All",
  "North America",
  "South America",
  "Europe",
  "Asia",
  "Oceania",
  "Africa & Middle East",
];

function normalized(value) {
  return String(value ?? "").trim().toLocaleLowerCase();
}

export function uniqueValues(leads, field) {
  return [...new Set(leads.map((lead) => String(lead[field] ?? "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

function toDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function presetRange(preset) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let from = start;
  let to = start;

  switch (preset) {
    case "YESTERDAY":
      from = new Date(start);
      from.setDate(from.getDate() - 1);
      to = from;
      break;
    case "LAST_WEEK":
      to = new Date(start);
      to.setDate(to.getDate() - to.getDay() - 1);
      from = new Date(to);
      from.setDate(from.getDate() - 6);
      break;
    case "THIS_MONTH":
      from = new Date(today.getFullYear(), today.getMonth(), 1);
      to = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      break;
    case "LAST_MONTH":
      from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      to = new Date(today.getFullYear(), today.getMonth(), 0);
      break;
    case "THIS_YEAR":
      from = new Date(today.getFullYear(), 0, 1);
      to = new Date(today.getFullYear(), 11, 31);
      break;
    case "LAST_YEAR":
      from = new Date(today.getFullYear() - 1, 0, 1);
      to = new Date(today.getFullYear() - 1, 11, 31);
      break;
    default:
      break;
  }

  return { type: preset, from: toDateInput(from), to: toDateInput(to) };
}

function emptyFilters() {
  return {
    categories: [],
    funding: [],
    technologies: [],
    company: { region: "ALL", continent: "", country: "", countryCode: "", states: [], cities: [] },
    people: { name: "" },
    owner: [],
    date: { type: "", from: "", to: "" },
  };
}

export default function LeadFilters({ leads, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState("company");
  const [filters, setFilters] = useState(emptyFilters);
  const [options, setOptions] = useState({
    categories: [],
    funding: [],
    technologies: [],
    owners: [],
  });
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const closeTimer = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      setLoadError("");
      try {
        const objectInfo = await uiApiRequest("ui-api/object-info/Lead", "GET");
        const recordTypeId = objectInfo.defaultRecordTypeId;
        if (!recordTypeId) throw new Error("Salesforce did not return the Lead default record type.");

        const picklistFields = [
          ["categories", "Industry"],
          ["funding", "Funding_Stage__c"],
          ["technologies", "Technology__c"],
        ];
        const optionErrors = [];
        const results = await Promise.all(picklistFields.map(async ([key, field]) => {
          try {
            // const response = await uiApiRequest(
            //   `ui-api/picklist-values/${encodeURIComponent(recordTypeId)}/Lead/${encodeURIComponent(field)}`,
            //   "GET"
            // );
            // return [key, (response.values ?? []).map(({ label, value }) => ({ label, value }))];


            const response = await uiApiRequest(
              `ui-api/object-info/Lead/picklist-values/${encodeURIComponent(recordTypeId)}/${encodeURIComponent(field)}`,
              "GET"
            );

            console.log(`Picklist response for ${field}:`, response);

            return [
              key,
              (response.values ?? []).map(({ label, value }) => ({
                label,
                value,
              })),
            ];

          } catch (cause) {
            optionErrors.push(`${field}: ${cause instanceof Error ? cause.message : "Unable to load options."}`);
            return [key, []];
          }
        }));

        // let owners = [];
        // let ownerLoadError = "";
        // try {
        //   const currentUser = await uiApiRequest("chatter/users/me", "GET");
        //   if (currentUser.id) {
        //     const soql = `SELECT Id, Name FROM User WHERE ManagerId = '${currentUser.id}' AND IsActive = true ORDER BY Name`;
        //     const response = await uiApiRequest(`query?q=${encodeURIComponent(soql)}`, "GET");
        //     owners = (response.records ?? []).map((user) => ({ label: user.Name, value: user.Id }));
        //   }
        // } catch (cause) {
        //   ownerLoadError = cause instanceof Error ? cause.message : "Unable to load lead owners.";
        // }


        let owners = [];
        let ownerLoadError = "";

        try {
          const soql =
            "SELECT Id, Name FROM User WHERE IsActive = true ORDER BY Name LIMIT 200";

          const response = await uiApiRequest(
            `query?q=${encodeURIComponent(soql)}`,
            "GET"
          );

          console.log("Owner query response:", response);

          if (!Array.isArray(response.records)) {
            throw new Error("Owner query response does not contain a records array.");
          }

          owners = response.records.map((user) => ({
            label: user.Name,
            value: user.Id,
          }));

        } catch (cause) {
          console.error("Error loading Owner options:", cause);
          ownerLoadError =
            cause instanceof Error
              ? cause.message
              : "Unable to load lead owners.";
        }

        if (active) {
          setOptions(Object.fromEntries([...results, ["owners", owners]]));
          const errors = [
            ...optionErrors,
            ...(ownerLoadError ? [`Owner filter: ${ownerLoadError}`] : []),
          ];
          if (errors.length) setLoadError(`Some filter options are unavailable. ${errors.join(" ")}`);
        }
      } catch (cause) {
        if (active) {
          setLoadError(cause instanceof Error ? cause.message : "Unable to load filter options.");
        }
      } finally {
        if (active) setOptionsLoading(false);
      }
    }

    void loadOptions();
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  const leadDerived = useMemo(() => ({
    categories: uniqueValues(leads, "Industry").map((value) => ({ label: value, value })),
    funding: uniqueValues(leads, "Funding_Stage__c").map((value) => ({ label: value, value })),
    technologies: [...new Set(leads.flatMap((lead) => String(lead.Technology__c ?? "").split(";")))]
      .map((value) => value.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b))
      .map((value) => ({ label: value, value })),
  }), [leads]);

  const resolvedOptions = {
    categories: options.categories.length ? options.categories : leadDerived.categories,
    funding: options.funding.length ? options.funding : leadDerived.funding,
    technologies: options.technologies.length ? options.technologies : leadDerived.technologies,
    owners: options.owners,
  };

  const selectedCount = filters.categories.length
    + filters.funding.length
    + filters.technologies.length
    + filters.owner.length
    + (filters.people.name.trim() ? 1 : 0)
    + (filters.company.continent || filters.company.country || filters.company.region !== "ALL"
      || filters.company.states.length || filters.company.cities.length ? 1 : 0)
    + (filters.date.from && filters.date.to ? 1 : 0);

  function change(next) {
    setFilters(next);
    onChange(next);
  }

  function toggleValue(key, value) {
    const current = filters[key];
    const selected = current.includes(value);
    change({ ...filters, [key]: selected ? current.filter((item) => item !== value) : [...current, value] });
  }

  function chooseRegion(region) {
    change({
      ...filters,
      company: {
        ...filters.company,
        region,
        continent: "",
        country: "",
        countryCode: "",
        states: [],
        cities: [],
      },
    });
  }

  function changeDate(field, value) {
    change({
      ...filters,
      date: { ...filters.date, type: "CUSTOM", [field]: value },
    });
  }

  function reset() {
    change(emptyFilters());
  }

  function clearActiveFilter() {
    const defaults = emptyFilters();
    const filterKeys = {
      company: "company",
      industry: "categories",
      funding: "funding",
      technology: "technologies",
      people: "people",
      owner: "owner",
      date: "date",
    };
    const key = filterKeys[activeFilter];
    if (key) change({ ...filters, [key]: defaults[key] });
  }

  function isFilterApplied(filterId) {
    switch (filterId) {
      case "company":
        return Boolean(filters.company.continent || filters.company.country
          || filters.company.region !== "ALL" || filters.company.states.length
          || filters.company.cities.length);
      case "industry":
        return filters.categories.length > 0;
      case "funding":
        return filters.funding.length > 0;
      case "technology":
        return filters.technologies.length > 0;
      case "people":
        return Boolean(filters.people.name.trim());
      case "owner":
        return filters.owner.length > 0;
      case "date":
        return Boolean(filters.date.from && filters.date.to);
      default:
        return false;
    }
  }

  function renderOptions(key, values) {
    if (values.length === 0) {
      return <p className="lead-filter-empty">No values are available for this filter.</p>;
    }
    return (
      <div className="lead-filter-options">
        {values.map(({ label, value }) => {
          const selected = filters[key].includes(value);
          return (
            <button
              key={value}
              type="button"
              className={`lead-filter-option${selected ? " is-selected" : ""}`}
              aria-pressed={selected}
              onClick={() => toggleValue(key, value)}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  }

  function renderActiveFilter() {
    switch (activeFilter) {
      case "company":
        return (
          <div className="lead-filter-location">
            <label className="lead-filter-label">Region</label>
            <div className="lead-filter-region-list">
              {REGION_OPTIONS.map((region) => (
                <button
                  key={region}
                  type="button"
                  className={`lead-filter-option${filters.company.region === (region === "All" ? "ALL" : region) ? " is-selected" : ""}`}
                  aria-pressed={filters.company.region === (region === "All" ? "ALL" : region)}
                  onClick={() => chooseRegion(region === "All" ? "ALL" : region)}
                >
                  {region}
                </button>
              ))}
            </div>
            <Suspense fallback={<p className="lead-filter-empty" role="status">Loading location options…</p>}>
              <CompanyLocationFilter
                company={filters.company}
                onChange={(company) => change({ ...filters, company })}
              />
            </Suspense>
          </div>
        );
      case "industry":
        return <>{renderOptions("categories", resolvedOptions.categories)}</>;
      case "funding":
        return (
          <>
            <p className="lead-filter-description">Company Size / Funding Stage</p>
            {renderOptions("funding", resolvedOptions.funding)}
          </>
        );
      case "technology":
        return <>{renderOptions("technologies", resolvedOptions.technologies)}</>;
      case "people":
        return (
          <label className="lead-filter-label" htmlFor="lead-people-name">
            Full Name
            <input
              id="lead-people-name"
              type="search"
              className="lead-filter-search"
              placeholder="Enter name"
              value={filters.people.name}
              onChange={(event) => change({ ...filters, people: { name: event.target.value } })}
            />
          </label>
        );
      case "owner":
        return <>{renderOptions("owner", resolvedOptions.owners)}</>;
      case "date":
        return (
          <>
            <div className="lead-filter-options">
              {DATE_PRESETS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`lead-filter-option${filters.date.type === value ? " is-selected" : ""}`}
                  aria-pressed={filters.date.type === value}
                  onClick={() => change({ ...filters, date: presetRange(value) })}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="lead-filter-date-range">
              <label>From<input type="date" value={filters.date.from} onChange={(event) => changeDate("from", event.target.value)} /></label>
              <label>To<input type="date" value={filters.date.to} onChange={(event) => changeDate("to", event.target.value)} /></label>
            </div>
            {filters.date.type === "CUSTOM" && (!filters.date.from || !filters.date.to) && (
              <p className="lead-filter-hint">Select both dates to apply a custom range.</p>
            )}
          </>
        );
      default:
        return null;
    }
  }

  return (
    <div
      className="lead-filters"
      onMouseEnter={() => {
        if (closeTimer.current) window.clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }}
      onMouseLeave={() => {
        closeTimer.current = window.setTimeout(() => setIsOpen(false), 180);
      }}
    >
      <button
        type="button"
        className={`lead-filter-trigger${selectedCount ? " has-active" : ""}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => setIsOpen((current) => !current)}
      >
        <Filter size={16} aria-hidden="true" />
        Filters
        {selectedCount > 0 && <span className="lead-filter-count">{selectedCount}</span>}
        <ChevronDown className={isOpen ? "is-rotated" : ""} size={15} aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="lead-filter-popover" role="dialog" aria-label="Filter leads">
          <div className="lead-filter-popover-header">
            <div><h2>Filter Leads</h2><p>Choose criteria to narrow your lead list.</p></div>
            <button type="button" className="lead-filter-close" aria-label="Close filters" onClick={() => setIsOpen(false)}><X size={18} /></button>
          </div>
          <div className="lead-filter-pills" role="tablist" aria-label="Filter categories">
            {FILTERS.map(({ id, label, icon: Icon }) => {
              const active = activeFilter === id;
              const applied = isFilterApplied(id);
              return (
                <button key={id} type="button" role="tab" aria-selected={active} className={`lead-filter-pill${active ? " is-current" : ""}${applied ? " is-applied" : ""}`} onClick={() => setActiveFilter(id)}>
                  <Icon size={15} aria-hidden="true" />{label}
                </button>
              );
            })}
          </div>

          {/*   
          testing
          */}
          <div className="lead-filter-content">
            <h3>{FILTERS.find(({ id }) => id === activeFilter)?.label} Criteria</h3>
            {optionsLoading && <p className="lead-filter-hint" role="status">Loading Salesforce filter options…</p>}
            {/* {loadError && <p className="lead-filter-warning" role="status">{loadError}</p>} */}
            {renderActiveFilter()}
          </div>
          <div className="lead-filter-footer">
            <span>{selectedCount ? `${selectedCount} active filter${selectedCount === 1 ? "" : "s"}` : "No filters selected"}</span>
            <button type="button" onClick={clearActiveFilter} disabled={!isFilterApplied(activeFilter)}>
              Clear current
            </button>
            <button type="button" onClick={reset}><RotateCcw size={14} />Reset Filter</button>
          </div>
        </div>
      )}
    </div>
  );
}
