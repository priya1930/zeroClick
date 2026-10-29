
import { useEffect, useMemo, useState } from "react";
import State from "country-state-city/lib/state";
import { executeGraphQL } from "../../api/graphqlClient";
import { readLeadColumns } from "../../api/leadColumns";
import LeadFilters, { matchesRegion } from "./LeadFilters";
import LeadActions from "./LeadActions";
import LeadHoverCard, { clearLeadHoverCache, useLeadHoverCard } from "./LeadHoverCard";
import { getCountryCode, matchesContinent } from "./locationUtils";
import "./LeadTable.css";

const PAGE_SIZE = 10;
// Cells that open a hover card, as in the LWC dataTable (Company → company
// information slider, Lead Score → lead score slider).
const HOVER_COLUMNS = { Company: "company", LeadScore__c: "score" };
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
                Owner {
                  ... on User { Name { value } }
                  ... on Group { Name { value } }
                }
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
  }, { Id: node.Id, OwnerName: node.Owner?.Name?.value ?? "" });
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
    !matchesRegion(countryValues[1] || countryValues[2] || "", filters.company.region, lead.Region__c)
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
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const hoverCard = useLeadHoverCard();

  useEffect(() => {
    let cancelled = false;

    async function loadLeads() {
      setLoading(true);
      setError("");

      try {
        const currentColumns = configuredColumns();
        setColumns(currentColumns);
        const query = buildLeadsQuery(currentColumns);

        const allLeads = [];
        const queryColumns = [...new Set([
          ...currentColumns.map(({ key }) => key),
          ...FILTER_FIELDS,
        ])].map((key) => ({ key }));
        let after = null;
        let hasNextPage = true;

        while (hasNextPage) {
          const data = await executeGraphQL(query, { after });
          const connection = data?.uiapi?.query?.Lead;

          if (!connection) {
            throw new Error(
              "Salesforce returned no Lead query data."
            );
          }

          allLeads.push(
            ...connection.edges.map(({ node }) => mapLead(node, queryColumns))
          );

          hasNextPage = connection.pageInfo.hasNextPage;
          after = connection.pageInfo.endCursor;

          if (hasNextPage && !after) {
            throw new Error(
              "Salesforce pagination returned no cursor."
            );
          }
        }

        if (!cancelled) {
          setLeads(allLeads);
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

  const totalPages = Math.max(
    1,
    Math.ceil(filteredLeads.length / PAGE_SIZE)
  );

  const currentPage = Math.min(page, totalPages);

  const visibleLeads = filteredLeads.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  function handleSearch(value) {
    setSearch(value);
    setPage(1);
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

    setPage(1);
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
    hoverCard.close();
    clearLeadHoverCache();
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
          <p>View and manage your Salesforce lead records.</p>
        </div>

        {/* <span className="lead-count">
          {loading ? "Loading..." : `${filteredLeads.length} leads`}
        </span> */}
      </div>

      <div className="lead-toolbar">
        <div className="lead-toolbar-actions">
          <LeadFilters
            leads={leads}
            leadsLoading={loading}
            leadsError={error}
            onChange={(nextFilters) => {
              setFilters(nextFilters);
              setPage(1);
            }}
          />
          <LeadActions
            columns={columns}
            filteredLeads={filteredLeads}
            selectedIds={selectedIds}
            onClearSelection={clearSelection}
            onRefresh={refreshLeads}
          />
        </div>
        <input
          type="search"
          className="lead-search"
          placeholder="Search by name, company, email..."
          value={search}
          onChange={(event) => handleSearch(event.target.value)}
          aria-label="Search leads"
        />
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
        <div className="lead-state" role="status">
          Loading Lead records from Salesforce...
        </div>
      )}

      {!error && !loading && (
        <>
          <div className="lead-table-wrapper">
            <table className="lead-table">
              <thead>
                <tr>
                  <th scope="col" className="lead-select-column">
                    <input
                      type="checkbox"
                      aria-label="Select all Leads on this page"
                      checked={visibleLeads.length > 0 && visibleLeads.every(({ Id }) => selectedIds.includes(Id))}
                      onChange={(event) => handleSelectPage(event.target.checked)}
                    />
                  </th>
                  {columns.map(({ key, label }) => (
                    <th key={key} scope="col">
                      <button
                        type="button"
                        className="lead-sort-button"
                        onClick={() => handleSort(key)}
                        aria-label={`Sort by ${label}`}
                      >
                        {label}
                        <span aria-hidden="true">
                          {sortKey === key
                            ? sortDirection === "asc"
                              ? " ↑"
                              : " ↓"
                            : " ↕"}
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {visibleLeads.map((lead) => (
                  <tr key={lead.Id}>
                    <td className="lead-select-column">
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.Name || "Unnamed Lead"}`}
                        checked={selectedIds.includes(lead.Id)}
                        onChange={(event) => handleSelectLead(lead.Id, event.target.checked)}
                      />
                    </td>
                    <td>
                      <a
                        className="lead-record-link"
                        href={`/lightning/r/Lead/${lead.Id}/view`}
                        target="_blank"
                        rel="noreferrer"
                        aria-haspopup="dialog"
                        {...hoverCard.bind(lead.Id, "lead")}
                      >
                        {lead.Name || "Unnamed Lead"}
                      </a>
                    </td>
                    {columns.filter(({ key }) => key !== "Name").map(({ key }) => (
                      <td key={key}>
                        {HOVER_COLUMNS[key] && lead[key] !== ""
                          ? (
                            <span
                              className="lead-hover-trigger"
                              tabIndex={0}
                              aria-haspopup="dialog"
                              {...hoverCard.bind(lead.Id, HOVER_COLUMNS[key])}
                            >
                              {lead[key]}
                            </span>
                          )
                          : key === "OwnerId"
                            ? lead.OwnerName || lead[key] || "—"
                            : key === "Email" && lead[key]
                          ? <a href={`mailto:${lead[key]}`}>{lead[key]}</a>
                          : key === "Phone" && lead[key]
                            ? <a href={`tel:${lead[key]}`}>{lead[key]}</a>
                            : key === "Country" && lead[key]
                              // ? <span className="lead-country"><ReactCountryFlag countryCode={countryCode(lead[key])} svg title={lead[key]} aria-label={lead[key]} />{lead[key]}</span>
                              // : key === "Status"
                              ? <span className="lead-status">{lead[key] || "—"}</span>
                              : lead[key] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}

                {visibleLeads.length === 0 && (
                  <tr>
                    <td colSpan={columns.length + 1}>
                      <div className="lead-state">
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

          {hoverCard.card && (
            <LeadHoverCard
              key={`${hoverCard.card.leadId}-${hoverCard.card.variant}`}
              leadId={hoverCard.card.leadId}
              variant={hoverCard.card.variant}
              anchor={hoverCard.card.anchor}
              onMouseEnter={hoverCard.keepOpen}
              onMouseLeave={hoverCard.scheduleClose}
              onClose={hoverCard.close}
            />
          )}

          <div className="lead-pagination">
            <span>
              {filteredLeads.length === 0
                ? "0 records"
                : `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                  currentPage * PAGE_SIZE,
                  filteredLeads.length
                )} of ${filteredLeads.length}`}
            </span>

            <div className="lead-page-actions">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>

              <span>
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
