
import { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, ChevronsUpDown, Inbox, LoaderCircle, PanelRightOpen, Search } from "lucide-react";
import State from "country-state-city/lib/state";
import { executeGraphQL } from "../../api/graphqlClient";
import { readLeadColumns } from "../../api/leadColumns";
import { invalidateLeadData, readCache, STALE, writeCache } from "../../api/queryClient";
import LeadFilters, { matchesRegion } from "./LeadFilters";
import LeadActions from "./LeadActions";
import CountryFlag from "./CountryFlag";
import LeadSidePanel, { CompanyPanelTrigger, LeadScorePanelTrigger, websiteHref } from "./LeadSidePanel";
import { getCountryCode, matchesContinent } from "./locationUtils";
import Loader from "../Loader";
import "./LeadTable.css";

// Rows rendered at first and added each time the user scrolls near the end of the table.
const RENDER_BATCH = 30;
// Start rendering the next batch this far before the last row scrolls into view.
const LOAD_AHEAD_PX = 320;
const FILTER_FIELDS = [
  "Industry",
  "Funding_Stage__c",
  "Technology__c",
  "Country_Name__c",
  "State__c",
  "Country",
  "CountryCode",
  "State",
  "StateCode",
  "City",
  "Region__c",
  "OwnerId",
  "CreatedDate",
  "IsConverted",
];

function configuredColumns() {
  return readLeadColumns().map(({ apiName, label }) => ({
    key: apiName,
    label,
  }));
}

function buildLeadsQuery(columns) {
  const fields = [...new Set([
    ...columns.map(({ key }) => key),
    ...FILTER_FIELDS,
  ])]
    .map((key) => `${key} @optional { value }`)
    .join("\n");
  return `
    query GetLeads($after: String, $first: Int) {
      uiapi {
        query {
          Lead(first: $first, after: $after, upperBound: ${LEAD_UPPER_BOUND}, where: { IsConverted: { eq: false } }) {
            edges {
              node {
                Id
                ${fields}
              }
            }
            pageInfo { endCursor hasNextPage }
          }
        }
      }
    }`;
}

// One Lead by Id, with the same fields as the table (used after a create or edit).
function buildLeadByIdQuery(columns) {
  const fields = [...new Set([
    ...columns.map(({ key }) => key),
    ...FILTER_FIELDS,
  ])]
    .map((key) => `${key} @optional { value }`)
    .join("\n");
  return `
    query GetLead($id: ID) {
      uiapi {
        query {
          Lead(first: 1, where: { and: [{ Id: { eq: $id } }, { IsConverted: { eq: false } }] }) {
            edges {
              node {
                Id
                ${fields}
              }
            }
          }
        }
      }
    }`;
}

// The GraphQL UI API stops paging after 4,000 records unless upperBound is set; this lets the
// table read every Lead in the org. Converted leads are never shown, so Salesforce skips them.
const LEAD_UPPER_BOUND = 1000000;
// A small first page so the table appears quickly, then large pages for the rest.
const FIRST_PAGE_SIZE = 200;
const PAGE_SIZE = 2000;
// Global search: while not every Lead is loaded yet, the search box also asks Salesforce directly.
const REMOTE_SEARCH_MIN_LENGTH = 2;
const REMOTE_SEARCH_DEBOUNCE_MS = 350;
const REMOTE_SEARCH_LIMIT = 50;
// Text fields Salesforce can search with LIKE (field -> GraphQL type of its filter value); only
// those shown as table columns are used.
const REMOTE_SEARCH_FIELDS = {
  Name: "String",
  Company: "String",
  Title: "String",
  Email: "Email",
  Phone: "PhoneNumber",
  Website: "Url",
};
// One shared collator: same ordering as localeCompare(…, { numeric, sensitivity: "base" }) but
// about 15x faster, which matters when sorting tens of thousands of leads.
const SORT_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function leadFieldList(columns) {
  return [...new Set([
    ...columns.map(({ key }) => key),
    ...FILTER_FIELDS,
  ])];
}

/**
 * Leads (not yet loaded in the table) whose shown text fields contain the search term, read
 * straight from Salesforce with the GraphQL UI API.
 */
function buildLeadSearchQuery(columns) {
  const fields = leadFieldList(columns).map((key) => `${key} @optional { value }`).join("\n");
  const columnKeys = new Set(columns.map(({ key }) => key));
  const searchFields = Object.keys(REMOTE_SEARCH_FIELDS).filter((key) => key === "Name" || columnKeys.has(key));
  // Each filter takes the term as a variable of its own type (Email, PhoneNumber, ...).
  const variables = searchFields.map((key) => `$${key}: ${REMOTE_SEARCH_FIELDS[key]}`).join(", ");
  const conditions = searchFields.map((key) => `{ ${key}: { like: $${key} } }`).join(", ");
  return `
    query SearchLeads(${variables}, $first: Int) {
      uiapi {
        query {
          Lead(first: $first, where: { and: [{ IsConverted: { eq: false } }, { or: [${conditions}] }] }) {
            edges {
              node {
                Id
                ${fields}
              }
            }
          }
        }
      }
    }`;
}

/** A LIKE pattern that matches the term anywhere; % and _ typed by the user are literal. */
function likePattern(term) {
  return `%${term.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

/** True when two loaded leads hold the same values. */
function sameLead(a, b) {
  const keys = Object.keys(b);
  if (keys.length !== Object.keys(a).length) return false;
  return keys.every((key) => a[key] === b[key]);
}

/**
 * The freshly loaded leads, keeping the current object for every lead that did not change (and the
 * current list when nothing changed at all), so a reload does not re-render rows needlessly.
 */
function reuseUnchanged(current, next) {
  const currentById = new Map(current.map((lead) => [lead.Id, lead]));
  let changed = current.length !== next.length;
  const merged = next.map((lead, index) => {
    const previous = currentById.get(lead.Id);
    if (previous && sameLead(previous, lead)) {
      if (current[index] !== previous) changed = true;
      return previous;
    }
    changed = true;
    return lead;
  });
  return changed ? merged : current;
}

function sameColumns(a, b) {
  return a.length === b.length && a.every((column, index) =>
    column.key === b[index].key && column.label === b[index].label);
}

/** Cache entry for the loaded leads (one per set of shown columns, since those decide the fields). */
function leadsCacheKey(columns) {
  return ["leads", columns.map(({ key }) => key).join(",")];
}

// Search, filters, sort and scroll position when you left the Leads page, restored when you return.
let savedView = null;

function mapLead(node, columns) {
  return columns.reduce((lead, { key }) => {
    const field = node[key];
    lead[key] = field && typeof field === "object" ? field.value ?? "" : field ?? "";
    return lead;
  }, { Id: node.Id });
}

export function matchesFilters(lead, filters) {
  if (lead.IsConverted === true) return false;
  if (!filters) return true;

  if (filters.categories.length && !filters.categories.includes(String(lead.Industry ?? ""))) {
    return false;
  }
  if (filters.funding.length) {
    // Multi-select picklist: "Startups;Small Businesses" matches either value.
    const stages = String(lead.Funding_Stage__c ?? "").split(";").map((value) => value.trim());
    if (!filters.funding.some((stage) => stages.includes(stage))) return false;
  }
  if (filters.technologies.length) {
    const technologies = String(lead.Technology__c ?? "").split(";").map((value) => value.trim());
    if (!filters.technologies.some((technology) => technologies.includes(technology))) return false;
  }
  if (filters.owner.length && !filters.owner.includes(String(lead.OwnerId ?? ""))) {
    return false;
  }
  if (filters.people.name.trim() &&
    !String(lead.Name ?? "").toLocaleLowerCase().includes(filters.people.name.trim().toLocaleLowerCase())) {
    return false;
  }

  const countryValues = [lead.CountryCode, lead.Country_Name__c, lead.Country].filter(Boolean);
  const state = String(lead.State__c || lead.State || lead.StateCode || "");
  const stateCode = String(lead.StateCode ?? "");
  const city = String(lead.City__c || lead.City || "");

  if (
    filters.company.country &&
    !countryValues.some((value) =>
      String(value).trim().toLocaleLowerCase() === filters.company.country.trim().toLocaleLowerCase()
      || (filters.company.countryCode && getCountryCode(value) === filters.company.countryCode.toUpperCase())
    )
  ) {
    return false;
  }

  if (
    filters.company.continent &&
    !matchesContinent(lead, filters.company.continent)
  ) {
    return false;
  }

  if (
    filters.company.region !== "ALL" &&
    !matchesRegion(lead.CountryCode || lead.Country_Name__c || lead.Country || "", filters.company.region, lead.Region__c)
  ) {
    return false;
  }

  if (
    filters.company.states?.length &&
    !filters.company.states.some((value) =>
      value.toLocaleLowerCase() === state.toLocaleLowerCase()
      || value.toLocaleLowerCase() === stateCode.toLocaleLowerCase()
      || State.getStatesOfCountry(filters.company.countryCode)
        .some((option) =>
          option.isoCode.toLocaleLowerCase() === stateCode.toLocaleLowerCase()
          && option.name.toLocaleLowerCase() === value.toLocaleLowerCase()
        )
    )
  ) {
    return false;
  }

  if (
    filters.company.cities?.length &&
    !filters.company.cities.some(
      (value) => value.toLocaleLowerCase() === city.toLocaleLowerCase()
    )
  ) {
    return false;
  }

  if (filters.date.from && filters.date.to) {
    const createdDate = new Date(lead.CreatedDate);
    if (Number.isNaN(createdDate.getTime())) return false;
    const date = [
      createdDate.getFullYear(),
      String(createdDate.getMonth() + 1).padStart(2, "0"),
      String(createdDate.getDate()).padStart(2, "0"),
    ].join("-");
    if (date < filters.date.from || date > filters.date.to) return false;
  }

  return true;
}

function initials(name) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function hasActiveFilters(filters) {
  return Boolean(filters && (
    filters.categories.length ||
    filters.funding.length ||
    filters.technologies.length ||
    filters.owner.length ||
    filters.people.name.trim() ||
    filters.company.country ||
    filters.company.continent ||
    filters.company.region !== "ALL" ||
    filters.company.states?.length ||
    filters.company.cities?.length ||
    (filters.date.from && filters.date.to)
  ));
}

export default function LeadTable() {
  // The view from the last visit (null the first time).
  const initialView = useRef(savedView).current;
  const [leads, setLeads] = useState([]);
  const [columns, setColumns] = useState(() => configuredColumns());
  const [search, setSearch] = useState(initialView?.search ?? "");
  const [filters, setFilters] = useState(initialView?.filters ?? null);
  const [sortKey, setSortKey] = useState(initialView?.sortKey ?? "Name");
  const [sortDirection, setSortDirection] = useState(initialView?.sortDirection ?? "asc");
  const [renderCount, setRenderCount] = useState(initialView?.renderCount ?? RENDER_BATCH);
  const [loading, setLoading] = useState(true);
  // True while later Salesforce pages are still arriving after the first one is shown.
  const [loadingMore, setLoadingMore] = useState(false);
  // True once every Lead is loaded: the table search then covers all of them by itself.
  const [allLoaded, setAllLoaded] = useState(false);
  // Global search results from Salesforce for a term ({ term, leads }), and whether one is running.
  const [remoteResults, setRemoteResults] = useState({ term: "", leads: [] });
  const [remoteSearching, setRemoteSearching] = useState(false);
  const remoteCacheRef = useRef(new Map());
  const remoteRequestRef = useRef(0);
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const [error, setError] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [panel, setPanel] = useState(null);
  const closePanel = useCallback(() => setPanel(null), []);
  // Leads saved in this session (Id -> lead, or null once it no longer shows). Pages still
  // streaming in may carry an older copy, so these win until the next full reload.
  const savedLeadsRef = useRef(new Map());

  function withSavedLeads(leadsById) {
    savedLeadsRef.current.forEach((lead, id) => {
      if (lead) leadsById.set(id, lead);
      else leadsById.delete(id);
    });
    return [...leadsById.values()];
  }

  // Remember the view when leaving the page; the scroll position is tracked as it changes.
  const viewRef = useRef(null);
  viewRef.current = { search, filters, sortKey, sortDirection, renderCount };
  const scrollTopRef = useRef(initialView?.scrollTop ?? 0);
  const pendingScrollRef = useRef(initialView?.scrollTop ?? 0);
  useEffect(() => () => {
    savedView = { ...viewRef.current, scrollTop: scrollTopRef.current };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // A reload after an action (create, edit, delete, convert) keeps the current table on screen
    // while the fresh data loads in the background.
    let silent = refreshVersion > 0;
    // Whether leads are on screen (a later failure then keeps them there).
    let shown = silent;
    let finished = false;
    const cacheKey = leadsCacheKey(configuredColumns());
    let useCacheOnly = false;

    // Coming back to the page: show the leads loaded before at once. Salesforce is only asked
    // again (quietly, in the background) once they are older than STALE.leads or a lead changed
    // on another page meanwhile.
    if (!silent) {
      const cached = readCache(cacheKey, STALE.leads);
      if (cached.data) {
        setLeads(cached.data);
        setLoading(false);
        setAllLoaded(true);
        silent = true;
        shown = true;
        useCacheOnly = cached.fresh;
      }
    }

    async function loadLeads() {
      if (!silent) {
        setLoading(true);
        setAllLoaded(false);
      }
      setLoadingMore(false);
      setError("");
      savedLeadsRef.current = new Map();
      remoteCacheRef.current = new Map();

      try {
        const currentColumns = configuredColumns();
        setColumns((current) => sameColumns(current, currentColumns) ? current : currentColumns);
        const query = buildLeadsQuery(currentColumns);

        // Pages are collected here (keyed by Id, so a record returned twice is never duplicated)
        // and handed to React once, when the last page has arrived.
        const leadsById = new Map();
        let firstPage = true;
        const queryColumns = leadFieldList(currentColumns).map((key) => ({ key }));
        let after = null;
        let hasNextPage = true;

        while (hasNextPage) {
          if (cancelled) return;
          // Always read current data: the SDK would otherwise reuse a copy up to 5 minutes old, hiding
          // changes made since (in ZeroClick, in Salesforce, or synced in from a CRM).
          const data = await executeGraphQL(
            query,
            { after, first: firstPage ? FIRST_PAGE_SIZE : PAGE_SIZE },
            { cacheControl: "no-cache" }
          );
          const connection = data?.uiapi?.query?.Lead;

          if (!connection) {
            throw new Error(
              "Salesforce returned no Lead query data."
            );
          }

          connection.edges.forEach(({ node }) => {
            const lead = mapLead(node, queryColumns);
            leadsById.set(lead.Id, lead);
          });

          hasNextPage = connection.pageInfo.hasNextPage;
          after = connection.pageInfo.endCursor;

          if (hasNextPage && !after) {
            throw new Error(
              "Salesforce pagination returned no cursor."
            );
          }

          if (cancelled) return;
          // First load: the first page shows straight away so the table appears quickly. Every
          // later page is only collected; the table is not touched until all have arrived.
          if (firstPage && !silent && hasNextPage) {
            setLeads(withSavedLeads(new Map(leadsById)));
            setLoading(false);
            setLoadingMore(true);
            shown = true;
          }
          firstPage = false;
        }

        if (cancelled) return;
        // One update with every Lead; rows that did not change keep their current objects. The
        // "+" on the count goes away in the same update, so no partial total is ever shown.
        const allLeads = withSavedLeads(leadsById);
        writeCache(cacheKey, allLeads);
        startTransition(() => {
          setLeads((current) => reuseUnchanged(current, allLeads));
          setLoading(false);
          setLoadingMore(false);
          setAllLoaded(true);
        });
        finished = true;
      } catch (err) {
        if (cancelled) return;
        if (shown) {
          // Keep the leads already on screen; global search still finds the others.
          console.warn("Lead table: loading leads in the background failed.", err);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load Leads."
          );
        }
      } finally {
        if (!cancelled && !finished) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }

    if (!useCacheOnly) loadLeads();

    return () => {
      cancelled = true;
    };
  }, [refreshVersion]);

  // Edits, new and removed rows made here go into the cache too, so coming back shows them.
  useEffect(() => {
    if (allLoaded && leads.length) writeCache(leadsCacheKey(columns), leads, { keepAge: true });
  }, [leads, allLoaded, columns]);

  // Back on the page: return to where the list was scrolled to.
  useEffect(() => {
    const wrapper = scrollRef.current;
    if (loading || !wrapper) return undefined;
    if (pendingScrollRef.current && leads.length) {
      wrapper.scrollTop = pendingScrollRef.current;
      pendingScrollRef.current = 0;
    }
    const remember = () => { scrollTopRef.current = wrapper.scrollTop; };
    wrapper.addEventListener("scroll", remember, { passive: true });
    return () => wrapper.removeEventListener("scroll", remember);
  }, [loading, leads.length]);

  // Global search: until every Lead is loaded, also ask Salesforce for Leads matching the term
  // (debounced, cached per term, and only the answer to the latest term is kept).
  const searchTerm = search.trim();
  useEffect(() => {
    const requestId = ++remoteRequestRef.current;
    if (allLoaded || loading || searchTerm.length < REMOTE_SEARCH_MIN_LENGTH) {
      setRemoteSearching(false);
      return undefined;
    }
    const cacheKey = searchTerm.toLowerCase();
    const cached = remoteCacheRef.current.get(cacheKey);
    if (cached) {
      setRemoteResults((current) => current.leads === cached ? current : { term: searchTerm, leads: cached });
      setRemoteSearching(false);
      return undefined;
    }
    setRemoteSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const pattern = likePattern(searchTerm);
        const variables = { first: REMOTE_SEARCH_LIMIT };
        Object.keys(REMOTE_SEARCH_FIELDS).forEach((key) => { variables[key] = pattern; });
        const query = buildLeadSearchQuery(columns);
        // Only the variables the query declares are sent.
        Object.keys(variables).forEach((key) => {
          if (key !== "first" && !query.includes(`$${key}:`)) delete variables[key];
        });
        const data = await executeGraphQL(query, variables);
        const queryColumns = leadFieldList(columns).map((key) => ({ key }));
        const found = (data?.uiapi?.query?.Lead?.edges ?? []).map(({ node }) => mapLead(node, queryColumns));
        remoteCacheRef.current.set(cacheKey, found);
        if (requestId === remoteRequestRef.current) setRemoteResults({ term: searchTerm, leads: found });
      } catch (err) {
        console.warn("Lead table: global search failed.", err);
      } finally {
        if (requestId === remoteRequestRef.current) setRemoteSearching(false);
      }
    }, REMOTE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchTerm, allLoaded, loading, columns]);

  // Leads found by global search that the table has not loaded yet. Results for an earlier,
  // shorter term stay until the new answer arrives (the term filter below still applies), so the
  // rows do not flicker while typing.
  const extraLeads = useMemo(() => {
    const term = searchTerm.toLowerCase();
    if (allLoaded || !remoteResults.leads.length || !term.startsWith(remoteResults.term.toLowerCase())) return [];
    const loaded = new Set(leads.map(({ Id }) => Id));
    return remoteResults.leads.filter(({ Id }) => !loaded.has(Id) && !savedLeadsRef.current.has(Id));
  }, [allLoaded, remoteResults, searchTerm, leads]);

  // Typing stays responsive: filtering tens of thousands of leads follows a moment later.
  const deferredSearch = useDeferredValue(search);

  const filteredLeads = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    const candidates = extraLeads.length ? [...leads, ...extraLeads] : leads;

    const filtered = candidates.filter((lead) =>
      columns.some(({ key }) =>
        String(lead[key] ?? "").toLowerCase().includes(term)
      ) && matchesFilters(lead, filters)
    );

    return filtered.sort((a, b) => {
      const first = String(a[sortKey] ?? "");
      const second = String(b[sortKey] ?? "");

      const comparison = SORT_COLLATOR.compare(first, second);

      return sortDirection === "asc"
        ? comparison
        : -comparison;
    });
  }, [leads, extraLeads, columns, deferredSearch, filters, sortKey, sortDirection]);

  const visibleLeads = filteredLeads.slice(0, renderCount);
  const hasMoreRows = renderCount < filteredLeads.length;

  // A new search, filter or sort starts again from the top with one batch of rows.
  function resetScroll() {
    setRenderCount(RENDER_BATCH);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  // Render the next batch when the sentinel row nears the bottom of the table's scroll area.
  useEffect(() => {
    const wrapper = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!wrapper || !sentinel || !hasMoreRows) return undefined;
    // The table scrolls inside its card on larger screens; on phones the page itself scrolls.
    const root = getComputedStyle(wrapper).maxHeight === "none" ? null : wrapper;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setRenderCount((count) => Math.min(count + RENDER_BATCH, filteredLeads.length));
      }
    }, { root, rootMargin: `0px 0px ${LOAD_AHEAD_PX}px 0px` });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreRows, filteredLeads.length, renderCount, loading]);

  function handleSearch(value) {
    setSearch(value);
    resetScroll();
  }

  function handleSort(key) {
    if (sortKey === key) {
      setSortDirection((current) =>
        current === "asc" ? "desc" : "asc"
      );
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }

    resetScroll();
  }

  function handleSelectLead(leadId, selected) {
    setSelectedIds((current) =>
      selected
        ? current.includes(leadId) ? current : [...current, leadId]
        : current.filter((id) => id !== leadId)
    );
  }

  function handleSelectPage(selected) {
    const visibleIds = visibleLeads.map(({ Id }) => Id);
    setSelectedIds((current) => selected
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.includes(id))
    );
  }

  function refreshLeads() {
    setRefreshVersion((current) => current + 1);
    invalidateLeadData("leads");
  }

  // A created or edited Lead: fetch only that record (fast) and put it in the table, instead of
  // reloading every Lead. Falls back to a full reload if it cannot be read.
  async function refreshLead(leadId) {
    if (!leadId) {
      refreshLeads();
      return;
    }
    try {
      const data = await executeGraphQL(buildLeadByIdQuery(columns), { id: leadId }, { cacheControl: "no-cache" });
      const node = data?.uiapi?.query?.Lead?.edges?.[0]?.node;
      const queryColumns = leadFieldList(columns).map((key) => ({ key }));
      const lead = node ? mapLead(node, queryColumns) : null;
      savedLeadsRef.current.set(leadId, lead);
      setLeads((current) => {
        const others = current.filter(({ Id }) => Id !== leadId);
        return lead ? [lead, ...others] : others;
      });
      invalidateLeadData("leads");
    } catch {
      refreshLeads();
    }
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  return (
    <section className="lead-page">
      {/* Aurora background behind the heading switched off for a cleaner top section.
      <div className="lead-page-aurora" aria-hidden="true">
        <span className="lead-aurora-blob is-one" />
        <span className="lead-aurora-blob is-two" />
        <span className="lead-aurora-blob is-three" />
      </div> */}

      <div className="lead-heading">
        <div className="lead-heading-text">
          {/* <span className="lead-eyebrow">Sales pipeline</span> */}
          <h1>Leads</h1>
        </div>
        <div className="lead-toolbar-actions">
          <LeadActions
            columns={columns}
            filteredLeads={filteredLeads}
            selectedIds={selectedIds}
            onClearSelection={clearSelection}
            onRefresh={refreshLeads}
            onLeadSaved={refreshLead}
          />
        </div>
      </div>

      {/* One glass bar: search, filter chips and the result count. */}
      <div className="lead-controls">
        <label className="lead-search-field">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="lead-search"
            placeholder="Search by name, company, email..."
            value={search}
            onChange={(event) => handleSearch(event.target.value)}
            aria-label="Search leads"
          />
        </label>

        <span className="lead-controls-divider" aria-hidden="true" />

        <LeadFilters
          leads={leads}
          initialFilters={initialView?.filters ?? null}
          onChange={(nextFilters) => {
            setFilters(nextFilters);
            resetScroll();
          }}
        />

        <span className="lead-results" aria-live="polite">
          {loading
            ? "Loading…"
            : filteredLeads.length === 0
              ? "0 records"
              : <>Showing <strong>{visibleLeads.length.toLocaleString()}</strong> of <strong>{filteredLeads.length.toLocaleString()}{loadingMore ? "+" : ""}</strong> leads</>}
          {remoteSearching && " · Searching all leads…"}
        </span>
      </div>

      {error && (
        <div className="lead-error" role="alert">
          <strong>Unable to load leads.</strong>
          <p>{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
          >
            Reload page
          </button>
        </div>
      )}

      {!error && loading && (
        <div className="lead-table-card">
          <Loader size="lg" label="Loading leads from Salesforce…" />
        </div>
      )}

      {!error && !loading && (
        <div className="lead-table-card">
          <div className="lead-table-wrapper" ref={scrollRef}>
            <table className="lead-table">
              <thead>
                <tr>
                  <th scope="col" className="lead-select-column">
                    <input
                      type="checkbox"
                      aria-label="Select all loaded Leads"
                      checked={visibleLeads.length > 0 && visibleLeads.every(({ Id }) => selectedIds.includes(Id))}
                      onChange={(event) => handleSelectPage(event.target.checked)}
                    />
                  </th>
                  {columns.map(({ key, label }) => (
                    <th key={key} scope="col" aria-sort={sortKey === key ? (sortDirection === "asc" ? "ascending" : "descending") : undefined}>
                      <button
                        type="button"
                        className={`lead-sort-button${sortKey === key ? " is-sorted" : ""}`}
                        onClick={() => handleSort(key)}
                        aria-label={`Sort by ${label}`}
                      >
                        {label}
                        {/* Hint: cells in these columns open a detail card. */}
                        {/* {(key === "Company" || key === "LeadScore__c") && (
                          <PanelRightOpen size={12} className="lead-th-hint" aria-hidden="true" />
                        )} */}
                        {sortKey === key
                          ? sortDirection === "asc"
                            ? <ArrowUp size={13} aria-hidden="true" />
                            : <ArrowDown size={13} aria-hidden="true" />
                          : <ChevronsUpDown size={13} aria-hidden="true" />}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {visibleLeads.map((lead) => (
                  <tr key={lead.Id} className={selectedIds.includes(lead.Id) ? "is-selected" : undefined}>
                    <td className="lead-select-column">
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.Name || "Unnamed Lead"}`}
                        checked={selectedIds.includes(lead.Id)}
                        onChange={(event) => handleSelectLead(lead.Id, event.target.checked)}
                      />
                    </td>
                    <td>
                      <span className="lead-name-cell">
                        <span className="lead-avatar" aria-hidden="true">{initials(lead.Name)}</span>
                        <a
                          className="lead-record-link"
                          // href={`/lightning/r/Lead/${lead.Id}/view`}
                          // target="_blank"
                          // rel="noreferrer"
                        >
                          {lead.Name || "Unnamed Lead"}
                        </a>
                      </span>
                    </td>
                    {columns.filter(({ key }) => key !== "Name").map(({ key }) => (
                      <td key={key}>
                        {key === "Company"
                          ? <CompanyPanelTrigger lead={lead} active={panel?.type === "company" && panel.lead.Id === lead.Id} onOpen={setPanel} />
                          : key === "LeadScore__c"
                            ? <LeadScorePanelTrigger lead={lead} scoreKey={key} active={panel?.type === "insights" && panel.lead.Id === lead.Id} onOpen={setPanel} />
                            : key === "Website" && lead[key]
                              ? <a href={websiteHref(String(lead[key]))} target="_blank" rel="noreferrer">{lead[key]}</a>
                            : key === "Email" && lead[key]
                              ? <a href={`mailto:${lead[key]}`}>{lead[key]}</a>
                              : key === "Phone" && lead[key]
                                ? <a href={`tel:${lead[key]}`}>{lead[key]}</a>
                                : key === "Country" && lead[key]
                                  ? <span className="lead-country"><CountryFlag code={getCountryCode(lead.CountryCode || lead[key])} />{lead[key]}</span>
                                  : key === "Status" && lead[key]
                                    ? <span className={`lead-stage is-${String(lead[key]).toLowerCase().replace(/[^a-z]+/g, "-")}`}>{lead[key]}</span>
                                    : lead[key] || <span className="lead-empty-value">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}

                {(hasMoreRows || (loadingMore && visibleLeads.length > 0)) && (
                  <tr className="lead-load-more" ref={sentinelRef}>
                    <td colSpan={columns.length + 1}>
                      <span className="lead-load-more-indicator" role="status">
                        <LoaderCircle size={15} className="lead-spin" aria-hidden="true" />
                        {loadingMore && !hasMoreRows ? "Loading more leads" : ""}
                      </span>
                    </td>
                  </tr>
                )}

                {visibleLeads.length === 0 && (
                  <tr>
                    <td colSpan={columns.length + 1}>
                      <div className="lead-state">
                        <Inbox size={22} aria-hidden="true" />
                        {search || hasActiveFilters(filters)
                          ? "No leads match your search or filters."
                          : "No Lead records are available to display."}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* <div className="lead-table-status" aria-live="polite">
            <span>
              {filteredLeads.length === 0
                ? "0 records"
                : `Showing ${visibleLeads.length.toLocaleString()} of ${filteredLeads.length.toLocaleString()}${loadingMore ? "+" : ""} leads`}
            </span>
            {loadingMore
              ? <span className="lead-table-status-note"><LoaderCircle size={13} className="lead-spin" aria-hidden="true" />Fetching more records…</span>
              : !hasMoreRows && filteredLeads.length > 0 && (
                <span className="lead-table-status-note is-done"><CheckCircle2 size={13} aria-hidden="true" />All leads loaded</span>
              )}
          </div> */}
        </div>
      )}

      <LeadSidePanel panel={panel} scoreKey="LeadScore__c" onClose={closePanel} />
    </section>
  );
}
