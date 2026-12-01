import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  Cpu,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { uiApiRequest } from "../../api/salesforce";
import { loadUserDirectory, PROFILE_UPDATED_EVENT } from "../../api/userDirectory";
import { readCache, STALE, writeCache } from "../../api/queryClient";

// Filter options (Lead picklists and owners) rarely change: reused across pages for 30 minutes.
const FILTER_OPTIONS_KEY = ["lead-filter-options"];
const EMPTY_OPTIONS = { categories: [], funding: [], technologies: [], owners: [] };
import { EXIT_ANIMATION_MS } from "../../hooks/useAnimatedClose";
import UserAvatar from "../UserAvatar";

// Owner filter options: active people who can own records (system, guest and integration-only
// user types are left out), A–Z, with their Salesforce profile photos.
async function loadOwnerOptions(refresh = false) {
  const users = await loadUserDirectory(refresh);
  const people = users.filter(({ userType }) => userType === "Standard");
  return (people.length ? people : users).map((user) => ({
    label: user.name,
    value: user.id,
    description: user.title,
    photoUrl: user.smallPhotoUrl,
  }));
}

export { matchesRegion } from "./locationUtils";
const CompanyLocationFilter = lazy(() => import("./CompanyLocationFilter"));

const FILTERS = [
  { id: "date", label: "Created date", icon: CalendarDays },
  { id: "industry", label: "Industry", icon: Building2 },
  { id: "company", label: "Company location", icon: MapPin },
  { id: "funding", label: "Revenue", icon: CircleDollarSign },
  { id: "technology", label: "Technology", icon: Cpu },
  { id: "people", label: "Name", icon: UsersRound },
  { id: "owner", label: "Owner", icon: UserRound },
];

// Every filter is pinned as a chip in the bar (removing one only clears its value).
const DEFAULT_CHIPS = FILTERS.map(({ id }) => id);

const FILTER_STATE_KEYS = {
  company: "company",
  industry: "categories",
  funding: "funding",
  technology: "technologies",
  people: "people",
  owner: "owner",
  date: "date",
};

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

// Salesforce returns some picklist labels HTML-encoded ("Food &amp; Beverage").
function decodeEntities(text) {
  if (!text || !text.includes("&")) return text;
  const element = document.createElement("textarea");
  element.innerHTML = text;
  return element.value;
}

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

function formatShortDate(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Hover intent: a short delay before opening avoids cards popping up while the cursor
// just passes by; the close delay lets the cursor cross the gap between chip and card.
const HOVER_OPEN_DELAY_MS = 90;
const HOVER_CLOSE_DELAY_MS = 220;
// In the (+) card, hovering a filter name switches the options panel after this pause, so
// crossing other names on the way to the panel does not swap it.
const PREVIEW_SWITCH_DELAY_MS = 110;

export default function LeadFilters({ leads, onChange, initialFilters = null }) {
  // openId is a filter id (its editor is open), "add" (the Add Filter menu) or null.
  const [openId, setOpenId] = useState(null);
  // The popover that is playing its exit animation.
  const [closingId, setClosingId] = useState(null);
  // Chips playing their removal animation.
  const [leavingChips, setLeavingChips] = useState([]);
  const [visibleChips, setVisibleChips] = useState(DEFAULT_CHIPS);
  // The selection the Leads page had before (coming back to it), or none.
  const [filters, setFilters] = useState(() => initialFilters ?? emptyFilters());
  // The filter whose options show inside the (+) card (hovered, focused or clicked there).
  const [addPreviewId, setAddPreviewId] = useState(null);
  const addMenuRef = useRef(null);
  const previewTimer = useRef(null);
  const barRef = useRef(null);
  const openIdRef = useRef(null);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);
  const exitTimer = useRef(null);
  // True when the open card was opened by a click, so a second click closes it.
  const pinnedRef = useRef(false);
  const [options, setOptions] = useState(() => readCache(FILTER_OPTIONS_KEY, STALE.reference).data ?? EMPTY_OPTIONS);
  const [optionsLoading, setOptionsLoading] = useState(() => !readCache(FILTER_OPTIONS_KEY, STALE.reference).data);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      // Options from an earlier visit are already shown; read them again only once they are old.
      if (readCache(FILTER_OPTIONS_KEY, STALE.reference).fresh) {
        setOptionsLoading(false);
        return;
      }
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
                label: decodeEntities(label),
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
          // The REST SOQL endpoint (query?q=) is not served in this runtime (it returns an HTML page),
          // so active users are read through the GraphQL UI API, the same way the leads are loaded.
          owners = await loadOwnerOptions();
          if (owners.length === 0) {
            throw new Error("Salesforce returned no User records for the Owner filter.");
          }
        } catch (cause) {
          console.error("Error loading Owner options:", cause);
          ownerLoadError =
            cause instanceof Error
              ? cause.message
              : "Unable to load lead owners.";
        }

        const nextOptions = Object.fromEntries([...results, ["owners", owners]]);
        const errors = [
          ...optionErrors,
          ...(ownerLoadError ? [`Owner filter: ${ownerLoadError}`] : []),
        ];
        // Only complete options are kept, so a partial failure is tried again next time.
        if (!errors.length) writeCache(FILTER_OPTIONS_KEY, nextOptions);
        if (active) {
          setOptions(nextOptions);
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

  // Keep owner photos current after the signed-in user edits their profile picture.
  useEffect(() => {
    let active = true;
    function refreshOwners() {
      loadOwnerOptions()
        .then((owners) => { if (active && owners.length) setOptions((current) => ({ ...current, owners })); })
        .catch(() => undefined);
    }
    window.addEventListener(PROFILE_UPDATED_EVENT, refreshOwners);
    return () => {
      active = false;
      window.removeEventListener(PROFILE_UPDATED_EVENT, refreshOwners);
    };
  }, []);

  function clearTimers() {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
  }

  function showPopover(id, pinned) {
    clearTimers();
    window.clearTimeout(exitTimer.current);
    setClosingId(null);
    pinnedRef.current = pinned;
    openIdRef.current = id;
    setOpenId(id);
  }

  // Closes whatever is open, letting it fade out first.
  function hidePopover() {
    clearTimers();
    const current = openIdRef.current;
    if (!current) return;
    openIdRef.current = null;
    pinnedRef.current = false;
    setOpenId(null);
    setClosingId(current);
    window.clearTimeout(exitTimer.current);
    exitTimer.current = window.setTimeout(() => setClosingId(null), EXIT_ANIMATION_MS);
  }

  function hoverOpen(id) {
    window.clearTimeout(closeTimer.current);
    if (openIdRef.current === id) return;
    if (id === "add") setAddPreviewId(null);
    window.clearTimeout(openTimer.current);
    // Switching straight from one open card to another needs no delay.
    const delay = openIdRef.current ? 0 : HOVER_OPEN_DELAY_MS;
    openTimer.current = window.setTimeout(() => showPopover(id, false), delay);
  }

  // `id` is the chip (or "add") the pointer left. Only that chip's own card may close: when the
  // Add Filter menu collapses after picking a filter, its mouseleave must not close the editor
  // that was just opened for the new chip (this is what hid the Owner options).
  function hoverLeave(id) {
    window.clearTimeout(openTimer.current);
    if (openIdRef.current !== id) return;
    // Keep the card open while the user is typing or picking a value inside it.
    const active = document.activeElement;
    if (active && barRef.current?.contains(active) && active.matches("input, select, textarea")) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(hidePopover, HOVER_CLOSE_DELAY_MS);
  }

  function clickToggle(id) {
    if (id === "add" && openIdRef.current !== "add") setAddPreviewId(null);
    if (openIdRef.current === id && pinnedRef.current) hidePopover();
    else showPopover(id, true);
  }

  // Close on outside click or Escape.
  useEffect(() => {
    if (!openId) return undefined;
    function handlePointerDown(event) {
      if (barRef.current && !barRef.current.contains(event.target)) hidePopover();
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") hidePopover();
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openId]);

  useEffect(() => () => {
    clearTimers();
    window.clearTimeout(exitTimer.current);
    window.clearTimeout(previewTimer.current);
  }, []);

  useEffect(() => {
    if (openId === "add") return;
    const missing = FILTERS.map(({ id }) => id).filter((id) => !visibleChips.includes(id) && isFilterApplied(id));
    if (missing.length) setVisibleChips((current) => [...current, ...missing.filter((id) => !current.includes(id))]);
  }, [openId, filters]);

  // Keep the (+) card inside the window: shift it left when its options panel would overflow.
  useLayoutEffect(() => {
    const menu = addMenuRef.current;
    if (!menu || openId !== "add") return;
    menu.style.setProperty("--menu-shift", "0px");
    if (window.innerWidth <= 640) return;
    // Measured from the (+) wrapper and the card's layout width: the card's open animation scales
    // it, so its own on-screen rectangle is smaller than its final size for a moment.
    const left = menu.parentElement.getBoundingClientRect().left;
    const overflow = left + menu.offsetWidth - (window.innerWidth - 12);
    if (overflow > 0) menu.style.setProperty("--menu-shift", `${-Math.min(overflow, left - 12)}px`);
  }, [openId, addPreviewId, visibleChips.length]);

  const leadDerived = useMemo(() => ({
    categories: uniqueValues(leads, "Industry").map((value) => ({ label: value, value })),
    funding: uniqueValues(leads, "Funding_Stage__c").map((value) => ({ label: value, value })),
    technologies: [...new Set(leads.flatMap((lead) => String(lead.Technology__c ?? "").split(";")))]
      .map((value) => value.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b))
      .map((value) => ({ label: value, value })),
  }), [leads]);

  // Lead count per owner, shown next to each person in the Owner filter.
  const leadCountByOwner = useMemo(() => {
    const counts = new Map();
    leads.forEach((lead) => {
      const ownerId = String(lead.OwnerId ?? "");
      if (ownerId) counts.set(ownerId, (counts.get(ownerId) ?? 0) + 1);
    });
    return counts;
  }, [leads]);
  const [ownerQuery, setOwnerQuery] = useState("");

  const resolvedOptions = {
    categories: options.categories.length ? options.categories : leadDerived.categories,
    funding: options.funding.length ? options.funding : leadDerived.funding,
    technologies: options.technologies.length ? options.technologies : leadDerived.technologies,
    owners: options.owners,
  };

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
    setVisibleChips(DEFAULT_CHIPS);
    hidePopover();
  }

  function addFilter(filterId) {
    setVisibleChips((current) => current.includes(filterId) ? current : [...current, filterId]);
    showPopover(filterId, true);
  }

  // Clicking a filter in the (+) card shows its options and keeps the card open (pinned).
  function previewFilter(filterId, pin) {
    window.clearTimeout(previewTimer.current);
    setAddPreviewId(filterId);
    if (pin) pinnedRef.current = true;
  }

  function hoverPreview(filterId) {
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => setAddPreviewId(filterId), PREVIEW_SWITCH_DELAY_MS);
  }

  // Resets one filter's value without touching its chip.
  function clearFilterValue(filterId) {
    const key = FILTER_STATE_KEYS[filterId];
    if (key) change({ ...filters, [key]: emptyFilters()[key] });
  }

  // Removes a chip with a short fade/scale; default chips stay and just reset to "Any …".
  function removeFilter(filterId) {
    const key = FILTER_STATE_KEYS[filterId];
    if (key) change({ ...filters, [key]: emptyFilters()[key] });
    if (openIdRef.current === filterId) hidePopover();
    if (DEFAULT_CHIPS.includes(filterId)) return;
    setLeavingChips((current) => [...current, filterId]);
    window.setTimeout(() => {
      setVisibleChips((current) => current.filter((id) => id !== filterId));
      setLeavingChips((current) => current.filter((id) => id !== filterId));
    }, EXIT_ANIMATION_MS);
  }

  function labelsFor(values, options) {
    return values.map((value) => options.find((option) => option.value === value)?.label ?? value);
  }

  function summarize(names, emptyText, noun) {
    if (names.length === 0) return emptyText;
    if (names.length === 1) return names[0];
    return `${noun}: ${names.length}`;
  }

  // Short text shown on each chip, e.g. "All time", "Software", "Industry: 3".
  function chipLabel(filterId) {
    switch (filterId) {
      case "date": {
        const preset = DATE_PRESETS.find(({ value }) => value === filters.date.type);
        if (preset) return preset.label;
        if (filters.date.from && filters.date.to) {
          return `${formatShortDate(filters.date.from)} – ${formatShortDate(filters.date.to)}`;
        }
        return "All time";
      }
      case "industry":
        return summarize(labelsFor(filters.categories, resolvedOptions.categories), "Any industry", "Industry");
      case "funding":
        return summarize(labelsFor(filters.funding, resolvedOptions.funding), "Any revenue", "Revenue");
      case "technology":
        return summarize(labelsFor(filters.technologies, resolvedOptions.technologies), "Any technology", "Technology");
      case "owner":
        return summarize(labelsFor(filters.owner, resolvedOptions.owners), "Any owner", "Owners");
      case "people":
        return filters.people.name.trim() ? `Name: ${filters.people.name.trim()}` : "Any name";
      case "company": {
        const { company } = filters;
        const place = company.cities[0] || company.states[0] || company.country || company.continent
          || (company.region !== "ALL" ? company.region : "");
        if (!place) return "Any location";
        const extra = company.cities.length + company.states.length - 1;
        return extra > 0 ? `${place} +${extra}` : place;
      }
      default:
        return "";
    }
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

  function renderOwnerOptions() {
    const owners = resolvedOptions.owners;
    if (owners.length === 0) {
      return optionsLoading ? null : <p className="lead-filter-empty">No Salesforce users are available for this filter.</p>;
    }
    const term = ownerQuery.trim().toLocaleLowerCase();
    const visible = term
      ? owners.filter(({ label, description }) => `${label} ${description ?? ""}`.toLocaleLowerCase().includes(term))
      : owners;
    return (
      <>
        {owners.length > 5 && (
          <input
            type="search"
            className="lead-filter-search lead-owner-search"
            placeholder="Search users"
            aria-label="Search owners"
            value={ownerQuery}
            onChange={(event) => setOwnerQuery(event.target.value)}
          />
        )}
        <div className="lead-owner-list" role="group" aria-label="Lead owners">
          {visible.map(({ label, value, description, photoUrl }) => {
            const selected = filters.owner.includes(value);
            const count = leadCountByOwner.get(value) ?? 0;
            return (
              <button
                key={value}
                type="button"
                className={`lead-owner-option${selected ? " is-selected" : ""}`}
                aria-pressed={selected}
                onClick={() => toggleValue("owner", value)}
              >
                <UserAvatar name={label} photoUrl={photoUrl} className="zc-avatar lead-owner-avatar" />
                <span className="lead-owner-text">
                  <span>{label}</span>
                  {description && <small>{description}</small>}
                </span>
                <span className={`lead-owner-count${count ? "" : " is-zero"}`} title={`${count} loaded lead${count === 1 ? "" : "s"}`}>{count}</span>
                <span className="lead-owner-check" aria-hidden="true" />
              </button>
            );
          })}
          {visible.length === 0 && <p className="lead-filter-empty">No users match “{ownerQuery.trim()}”.</p>}
        </div>
      </>
    );
  }

  function renderFilterEditor(filterId) {
    switch (filterId) {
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
        return renderOwnerOptions();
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
                  onClick={() => change({
                    ...filters,
                    date: filters.date.type === value ? emptyFilters().date : presetRange(value),
                  })}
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

  const hiddenFilters = FILTERS.filter(({ id }) => !visibleChips.includes(id));
  const anyApplied = FILTERS.some(({ id }) => isFilterApplied(id));
  const previewFilterDef = hiddenFilters.find(({ id }) => id === addPreviewId) ?? hiddenFilters[0] ?? null;

  return (
    <div className="lead-filter-bar" ref={barRef} role="group" aria-label="Lead filters">
      {visibleChips.map((filterId) => {
        const filter = FILTERS.find(({ id }) => id === filterId);
        if (!filter) return null;
        const { label, icon: Icon } = filter;
        const applied = isFilterApplied(filterId);
        const open = openId === filterId;
        const closing = closingId === filterId;
        const leaving = leavingChips.includes(filterId);

        return (
          <div
            key={filterId}
            className={`lead-filter-chip-wrap${leaving ? " is-leaving" : ""}`}
            onMouseEnter={() => hoverOpen(filterId)}
            onMouseLeave={() => hoverLeave(filterId)}
          >
            <div className={`lead-filter-chip${applied ? " is-applied" : ""}${open ? " is-open" : ""}`}>
              <button
                type="button"
                className="lead-filter-chip-main"
                aria-expanded={open}
                aria-haspopup="dialog"
                title={label}
                onClick={() => clickToggle(filterId)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{chipLabel(filterId)}</span>
              </button>
              {applied && (
                <button
                  type="button"
                  className="lead-filter-chip-clear"
                  aria-label={`Clear ${label} filter`}
                  title="Clear filter"
                  onClick={() => removeFilter(filterId)}
                >
                  <X size={12} strokeWidth={2.5} aria-hidden="true" />
                </button>
              )}
            </div>

            {(open || closing) && (
              <div
                className={`lead-filter-editor is-${filterId}${closing ? " is-closing" : ""}`}
                role="dialog"
                aria-label={`${label} filter`}
              >
                <div className="lead-filter-editor-header">
                  <h3>{label}</h3>
                  <button
                    type="button"
                    className="lead-filter-remove"
                    aria-label={DEFAULT_CHIPS.includes(filterId) ? `Clear ${label} filter` : `Remove ${label} filter`}
                    title={DEFAULT_CHIPS.includes(filterId) ? "Clear filter" : "Remove filter"}
                    onClick={() => removeFilter(filterId)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
                <div className="lead-filter-editor-body">
                  {optionsLoading && filterId !== "date" && filterId !== "people" && filterId !== "company" && (
                    <p className="lead-filter-hint" role="status">Loading Salesforce filter options…</p>
                  )}
                  {renderFilterEditor(filterId)}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {hiddenFilters.length > 0 && (
      <div
        className="lead-filter-chip-wrap"
        onMouseEnter={() => hoverOpen("add")}
        onMouseLeave={() => hoverLeave("add")}
      >
        <button
          type="button"
          className={`lead-filter-add${openId === "add" ? " is-open" : ""}`}
          aria-label="Add filter"
          title="Add filter"
          aria-expanded={openId === "add"}
          aria-haspopup="menu"
          onClick={() => clickToggle("add")}
        >
          <Plus size={15} aria-hidden="true" />
        </button>

        {(openId === "add" || closingId === "add") && (
          <div
            ref={addMenuRef}
            className={`lead-filter-menu${previewFilterDef ? " has-flyout" : ""}${closingId === "add" ? " is-closing" : ""}`}
          >
            <div className="lead-filter-menu-list" role="menu" aria-label="Add filter">
              <p className="lead-filter-menu-title">Add Filter</p>
              {hiddenFilters.map(({ id, label, icon: Icon }) => {
                const active = previewFilterDef?.id === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitem"
                    className={`lead-filter-menu-item${active ? " is-active" : ""}`}
                    aria-haspopup="dialog"
                    aria-expanded={active}
                    onMouseEnter={() => hoverPreview(id)}
                    onFocus={() => previewFilter(id, false)}
                    onClick={() => previewFilter(id, true)}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <span className="lead-filter-menu-label">{label}</span>
                    {isFilterApplied(id) && <span className="lead-filter-menu-dot" aria-label="applied" />}
                    <ChevronRight size={14} className="lead-filter-menu-chevron" aria-hidden="true" />
                  </button>
                );
              })}
              {hiddenFilters.length === 0 && <p className="lead-filter-menu-empty">All filters are already shown.</p>}
              <div className="lead-filter-menu-divider" aria-hidden="true"><span>or</span></div>
              <button type="button" role="menuitem" className="lead-filter-menu-item" disabled={!anyApplied} onClick={reset}>
                <RotateCcw size={15} aria-hidden="true" />
                Clear all filters
              </button>
            </div>

            {/* The hovered filter's options, usable right here: values apply at once. */}
            {previewFilterDef && (
              <div
                className={`lead-filter-editor is-inline is-${previewFilterDef.id}`}
                onMouseEnter={() => window.clearTimeout(previewTimer.current)}
                role="group"
                aria-label={`${previewFilterDef.label} filter`}
              >
                <div className="lead-filter-editor-header">
                  <h3>{previewFilterDef.label}</h3>
                  {isFilterApplied(previewFilterDef.id) && (
                    <button
                      type="button"
                      className="lead-filter-inline-clear"
                      onClick={() => clearFilterValue(previewFilterDef.id)}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="lead-filter-editor-body" key={previewFilterDef.id}>
                  {optionsLoading && !["date", "people", "company"].includes(previewFilterDef.id) && (
                    <p className="lead-filter-hint" role="status">Loading Salesforce filter options…</p>
                  )}
                  {renderFilterEditor(previewFilterDef.id)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {anyApplied && (
        <button type="button" className="lead-filter-clear-all" onClick={reset}>
          <RotateCcw size={13} aria-hidden="true" />
          Clear all
        </button>
      )}
    </div>
  );
}
