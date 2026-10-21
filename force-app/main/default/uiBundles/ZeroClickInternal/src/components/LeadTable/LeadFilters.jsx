import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Filter, MapPin, RotateCcw, UserRound, UsersRound, X } from "lucide-react";
import ReactCountryFlag from "react-country-flag";
import { uiApiRequest } from "../../api/salesforce";

const FILTERS = [
  { id: "company", label: "Company Location", icon: MapPin },
  { id: "industry", label: "Industry", icon: Filter },
  { id: "funding", label: "Funding Stage", icon: Filter },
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

const COUNTRY_REGION = {
  "United States": "North America", Canada: "North America", Mexico: "North America",
  Anguilla: "North America", "Antigua and Barbuda": "North America", Aruba: "North America",
  Bahamas: "North America", Barbados: "North America", Belize: "North America",
  Bermuda: "North America", "Cayman Islands": "North America", "Costa Rica": "North America",
  Cuba: "North America", "Dominican Republic": "North America", "El Salvador": "North America",
  Grenada: "North America", Guatemala: "North America", Haiti: "North America",
  Honduras: "North America", Jamaica: "North America", Nicaragua: "North America",
  Panama: "North America", "Saint Kitts and Nevis": "North America", "Saint Lucia": "North America",
  "Saint Vincent and the Grenadines": "North America", "Trinidad and Tobago": "North America",
  "Turks and Caicos Islands": "North America",
  Argentina: "South America", Bolivia: "South America", Brazil: "South America",
  Chile: "South America", Colombia: "South America", Ecuador: "South America",
  "French Guiana": "South America", Guyana: "South America", Paraguay: "South America",
  Peru: "South America", Suriname: "South America", Uruguay: "South America",
  Venezuela: "South America",
  Albania: "Europe", Andorra: "Europe", Austria: "Europe", Belarus: "Europe",
  Belgium: "Europe", Bulgaria: "Europe", Croatia: "Europe", Cyprus: "Europe",
  "Czech Republic": "Europe", Denmark: "Europe", Estonia: "Europe", Finland: "Europe",
  France: "Europe", Germany: "Europe", Greece: "Europe", Hungary: "Europe",
  Iceland: "Europe", Ireland: "Europe", Italy: "Europe", Netherlands: "Europe",
  Norway: "Europe", Poland: "Europe", Portugal: "Europe", Romania: "Europe",
  Spain: "Europe", Sweden: "Europe", Switzerland: "Europe", Ukraine: "Europe",
  "United Kingdom": "Europe",
  India: "Asia", China: "Asia", Japan: "Asia", Singapore: "Asia", Malaysia: "Asia",
  Indonesia: "Asia", Thailand: "Asia", Vietnam: "Asia", "South Korea": "Asia",
  Australia: "Oceania", "New Zealand": "Oceania",
  "South Africa": "Africa & Middle East", Nigeria: "Africa & Middle East",
  Kenya: "Africa & Middle East", Egypt: "Africa & Middle East",
  "United Arab Emirates": "Africa & Middle East", "Saudi Arabia": "Africa & Middle East",
};

function normalized(value) {
  return String(value ?? "").trim().toLocaleLowerCase();
}

export function matchesRegion(country, region) {
  return COUNTRY_REGION[country] === region;
}

function uniqueValues(leads, field) {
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
      from = new Date(start);
      from.setDate(from.getDate() - 7);
      to = start;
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

function countryFlagCode(country) {
  const raw = String(country ?? "").trim();
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  const codeByName = {
    "united states": "US", canada: "CA", mexico: "MX", brazil: "BR", argentina: "AR",
    chile: "CL", colombia: "CO", peru: "PE", "united kingdom": "GB", france: "FR",
    germany: "DE", italy: "IT", spain: "ES", portugal: "PT", netherlands: "NL",
    switzerland: "CH", sweden: "SE", norway: "NO", denmark: "DK", finland: "FI",
    ireland: "IE", poland: "PL", ukraine: "UA", india: "IN", china: "CN", japan: "JP",
    singapore: "SG", malaysia: "MY", indonesia: "ID", thailand: "TH", vietnam: "VN",
    australia: "AU", "new zealand": "NZ", "south africa": "ZA", nigeria: "NG",
    egypt: "EG", "united arab emirates": "AE", "saudi arabia": "SA",
    "south korea": "KR", israel: "IL",
  };
  return codeByName[raw.toLocaleLowerCase()] ?? "";
}

function emptyFilters() {
  return {
    categories: [],
    funding: [],
    technologies: [],
    company: { region: "ALL", country: "", countryCode: "", states: [] },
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
    countries: [],
    states: [],
    owners: [],
  });
  const [countrySearch, setCountrySearch] = useState("");
  const [loadError, setLoadError] = useState("");
  const closeTimer = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      try {
        const objectInfo = await uiApiRequest("ui-api/object-info/Lead", "GET");
        const recordTypeId = objectInfo.defaultRecordTypeId;
        if (!recordTypeId) throw new Error("Salesforce did not return the Lead default record type.");

        const picklistFields = [
          ["categories", "Industry"],
          ["funding", "Funding_Stage__c"],
          ["technologies", "Technology__c"],
          ["countries", "CountryCode"],
          ["states", "StateCode"],
        ];
        const optionErrors = [];
        const results = await Promise.all(picklistFields.map(async ([key, field]) => {
          try {
            const response = await uiApiRequest(
              `ui-api/picklist-values/${encodeURIComponent(recordTypeId)}/Lead/${encodeURIComponent(field)}`,
              "GET"
            );
            return [key, (response.values ?? []).map(({ label, value }) => ({ label, value }))];
          } catch (cause) {
            optionErrors.push(`${field}: ${cause instanceof Error ? cause.message : "Unable to load options."}`);
            return [key, []];
          }
        }));

        let owners = [];
        let ownerLoadError = "";
        try {
          const currentUser = await uiApiRequest("chatter/users/me", "GET");
          if (currentUser.id) {
            const soql = `SELECT Id, Name FROM User WHERE ManagerId = '${currentUser.id}' AND IsActive = true ORDER BY Name`;
            const response = await uiApiRequest(`query?q=${encodeURIComponent(soql)}`, "GET");
            owners = (response.records ?? []).map((user) => ({ label: user.Name, value: user.Id }));
          }
        } catch (cause) {
          ownerLoadError = cause instanceof Error ? cause.message : "Unable to load lead owners.";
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
    countries: uniqueValues(leads, "Country").map((value) => ({ label: value, value })),
    states: uniqueValues(leads, "State").map((value) => ({ label: value, value })),
  }), [leads]);

  const resolvedOptions = {
    categories: options.categories.length ? options.categories : leadDerived.categories,
    funding: options.funding.length ? options.funding : leadDerived.funding,
    technologies: options.technologies.length ? options.technologies : leadDerived.technologies,
    countries: options.countries.length ? options.countries : leadDerived.countries,
    states: options.states.length ? options.states : leadDerived.states,
    owners: options.owners,
  };

  const filteredCountries = resolvedOptions.countries.filter(({ label, value }) =>
    (!countrySearch || normalized(`${label} ${value}`).includes(normalized(countrySearch)))
      && (filters.company.region === "ALL"
        || COUNTRY_REGION[label] === filters.company.region
        || COUNTRY_REGION[value] === filters.company.region)
  );

  const selectedCount = filters.categories.length
    + filters.funding.length
    + filters.technologies.length
    + filters.owner.length
    + (filters.people.name.trim() ? 1 : 0)
    + (filters.company.country || filters.company.region !== "ALL" || filters.company.states.length ? 1 : 0)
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

  function toggleState(value) {
    const selectedStates = filters.company.states.includes(value)
      ? filters.company.states.filter((item) => item !== value)
      : [...filters.company.states, value];
    change({ ...filters, company: { ...filters.company, states: selectedStates } });
  }

  function chooseCountry(value, label) {
    const selected = filters.company.countryCode === value;
    change({
      ...filters,
      company: {
        ...filters.company,
        country: selected ? "" : label,
        countryCode: selected ? "" : value,
        states: [],
      },
    });
  }

  function chooseRegion(region) {
    change({ ...filters, company: { ...filters.company, region, country: "", countryCode: "", states: [] } });
  }

  function changeDate(field, value) {
    change({
      ...filters,
      date: { ...filters.date, type: "CUSTOM", [field]: value },
    });
  }

  function reset() {
    setCountrySearch("");
    change(emptyFilters());
  }

  function renderOptions(key, values) {
    if (values.length === 0) {
      return <p className="lead-filter-empty">No options found in your Salesforce records.</p>;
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
            <label className="lead-filter-label" htmlFor="lead-country-search">Country</label>
            <input
              id="lead-country-search"
              type="search"
              className="lead-filter-search"
              placeholder="Search country..."
              value={countrySearch}
              onChange={(event) => setCountrySearch(event.target.value)}
            />
            <div className="lead-filter-country-grid">
              {filteredCountries.map(({ label, value }) => (
                <button
                  key={value}
                  type="button"
                  className={`lead-filter-country${filters.company.countryCode === value ? " is-selected" : ""}`}
                  aria-pressed={filters.company.countryCode === value}
                  onClick={() => chooseCountry(value, label)}
                >
                  {(countryFlagCode(value) || countryFlagCode(label)) && <ReactCountryFlag countryCode={countryFlagCode(value) || countryFlagCode(label)} svg aria-hidden="true" />}
                  <span>{label}</span>
                </button>
              ))}
              {filteredCountries.length === 0 && <p className="lead-filter-empty">No countries match your search.</p>}
            </div>
            {filters.company.country && (
              <>
                <span className="lead-filter-label">States / Cities</span>
                {renderOptionsForStates()}
                {filters.company.states.length > 0 && (
                  <div className="lead-filter-selected-list">
                    Selected: {filters.company.states.join(", ")}
                  </div>
                )}
              </>
            )}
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

  function renderOptionsForStates() {
    if (resolvedOptions.states.length === 0) {
      return <p className="lead-filter-empty">No state/city options are available for this country.</p>;
    }
    return (
      <div className="lead-filter-options">
        {resolvedOptions.states.map(({ label, value }) => {
          const selected = filters.company.states.includes(value);
          return (
            <button
              key={value}
              type="button"
              className={`lead-filter-option${selected ? " is-selected" : ""}`}
              aria-pressed={selected}
              onClick={() => toggleState(value)}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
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
              const applied = id === "industry" ? filters.categories.length > 0
                : id === "funding" ? filters.funding.length > 0
                  : id === "technology" ? filters.technologies.length > 0
                    : id === "people" ? Boolean(filters.people.name.trim())
                      : id === "owner" ? filters.owner.length > 0
                        : id === "date" ? Boolean(filters.date.from && filters.date.to)
                          : Boolean(filters.company.country || filters.company.region !== "ALL" || filters.company.states.length);
              return (
                <button key={id} type="button" role="tab" aria-selected={active} className={`lead-filter-pill${active ? " is-current" : ""}${applied ? " is-applied" : ""}`} onClick={() => setActiveFilter(id)}>
                  <Icon size={15} aria-hidden="true" />{label}
                </button>
              );
            })}
          </div>
          <div className="lead-filter-content">
            <h3>{FILTERS.find(({ id }) => id === activeFilter)?.label} Criteria</h3>
            {loadError && <p className="lead-filter-warning" role="status">{loadError}</p>}
            {renderActiveFilter()}
          </div>
          <div className="lead-filter-footer">
            <span>{selectedCount ? `${selectedCount} active filter${selectedCount === 1 ? "" : "s"}` : "No filters selected"}</span>
            <button type="button" onClick={reset}><RotateCcw size={14} />Reset Filter</button>
          </div>
        </div>
      )}
    </div>
  );
}
