
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, ChevronsUpDown, Inbox, LoaderCircle, Search } from "lucide-react";
import State from "country-state-city/lib/state";
import { executeGraphQL } from "../../api/graphqlClient";
import { readLeadColumns } from "../../api/leadColumns";
import LeadFilters, { matchesRegion } from "./LeadFilters";
import LeadActions from "./LeadActions";
import CountryFlag from "./CountryFlag";
import LeadSidePanel, { CompanyPanelTrigger, LeadScorePanelTrigger, websiteHref } from "./LeadSidePanel";
import { getCountryCode, matchesContinent } from "./locationUtils";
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
    query GetLeads($after: String) {
      uiapi {
        query {
          Lead(first: 200, after: $after) {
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
  if (filters.funding.length && !filters.funding.includes(String(lead.Funding_Stage__c ?? ""))) {
    return false;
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
  const [leads, setLeads] = useState([]);
  const [columns, setColumns] = useState(() => configuredColumns());
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(null);
  const [sortKey, setSortKey] = useState("Name");
  const [sortDirection, setSortDirection] = useState("asc");
  const [renderCount, setRenderCount] = useState(RENDER_BATCH);
  const [loading, setLoading] = useState(true);
  // True while later Salesforce pages are still arriving after the first one is shown.
  const [loadingMore, setLoadingMore] = useState(false);
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const [error, setError] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [panel, setPanel] = useState(null);
  const closePanel = useCallback(() => setPanel(null), []);

  useEffect(() => {
    let cancelled = false;

    async function loadLeads() {
      setLoading(true);
      setLoadingMore(false);
      setError("");

      try {
        const currentColumns = configuredColumns();
        setColumns(currentColumns);
        const query = buildLeadsQuery(currentColumns);

        // Keyed by Id so a record returned twice (e.g. edited while paging) is never duplicated.
        const leadsById = new Map();
        let firstPage = true;
        const queryColumns = [...new Set([
          ...currentColumns.map(({ key }) => key),
          ...FILTER_FIELDS,
        ])].map((key) => ({ key }));
        let after = null;
        let hasNextPage = true;

        while (hasNextPage) {
          // After an action (create, edit, delete, convert) bypass the SDK's query cache.
          const data = await executeGraphQL(
            query,
            { after },
            refreshVersion > 0 ? { cacheControl: "no-cache" } : undefined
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
          // Show the table as soon as the first page arrives; later pages stream in behind it.
          setLeads([...leadsById.values()]);
          if (firstPage) {
            firstPage = false;
            setLoading(false);
            setLoadingMore(hasNextPage);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load Leads."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }

    loadLeads();

    return () => {
      cancelled = true;
    };
  }, [refreshVersion]);

  const filteredLeads = useMemo(() => {
    const term = search.trim().toLowerCase();

    const filtered = leads.filter((lead) =>
      columns.some(({ key }) =>
        String(lead[key] ?? "").toLowerCase().includes(term)
      ) && matchesFilters(lead, filters)
    );

    return filtered.sort((a, b) => {
      const first = String(a[sortKey] ?? "");
      const second = String(b[sortKey] ?? "");

      const comparison = first.localeCompare(second, undefined, {
        numeric: true,
        sensitivity: "base",
      });

      return sortDirection === "asc"
        ? comparison
        : -comparison;
    });
  }, [leads, columns, search, filters, sortKey, sortDirection]);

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
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  return (
    <section className="lead-page">
      <div className="lead-heading">
        <div>
          <h1>Leads</h1>
        </div>

        {/* <span className="lead-count">
          {loading ? "Loading…" : `${filteredLeads.length.toLocaleString()} leads`}
        </span> */}
      </div>

      <div className="lead-toolbar">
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
        <div className="lead-toolbar-actions">
          <LeadActions
            columns={columns}
            filteredLeads={filteredLeads}
            selectedIds={selectedIds}
            onClearSelection={clearSelection}
            onRefresh={refreshLeads}
          />
        </div>
      </div>

      <div className="lead-filters">

        <LeadFilters
          leads={leads}
          onChange={(nextFilters) => {
            setFilters(nextFilters);
            resetScroll();
          }}
        />

         {/* <span className="lead-count">
          {loading ? "Loading…" : `${filteredLeads.length.toLocaleString()}${loadingMore ? "+" : ""} leads`}
        </span> */}
  
        <span>
              {filteredLeads.length === 0
                ? "0 records"
                : `Showing ${visibleLeads.length.toLocaleString()} of ${filteredLeads.length.toLocaleString()}${loadingMore ? "+" : ""} leads`}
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
        <div className="lead-table-card lead-skeleton" role="status">
          <span className="lead-sr-only">Loading Lead records from Salesforce...</span>
          <div className="lead-skeleton-head" aria-hidden="true" />
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="lead-skeleton-row" aria-hidden="true">
              <span /><span /><span /><span /><span /><span />
            </div>
          ))}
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
                          href={`/lightning/r/Lead/${lead.Id}/view`}
                          target="_blank"
                          rel="noreferrer"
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
                        {loadingMore && !hasMoreRows ? "Loading more leads from Salesforce…" : "Loading more leads…"}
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
