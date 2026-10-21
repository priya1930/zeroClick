
import { useEffect, useMemo, useState } from "react";
import ReactCountryFlag from "react-country-flag";
import { executeGraphQL } from "../../api/graphqlClient";
import { readLeadColumns } from "../../api/leadColumns";
import "./LeadTable.css";

const PAGE_SIZE = 10;

const COUNTRY_CODES = {
  "united states": "US",
  "united states of america": "US",
  usa: "US",
  "united kingdom": "GB",
  uk: "GB",
  "great britain": "GB",
  england: "GB",
  canada: "CA",
  australia: "AU",
  india: "IN",
  germany: "DE",
  france: "FR",
  italy: "IT",
  spain: "ES",
  mexico: "MX",
  brazil: "BR",
  japan: "JP",
  china: "CN",
  singapore: "SG",
  "new zealand": "NZ",
  ireland: "IE",
  netherlands: "NL",
  switzerland: "CH",
  sweden: "SE",
  norway: "NO",
  denmark: "DK",
  finland: "FI",
  portugal: "PT",
  belgium: "BE",
  austria: "AT",
  "south africa": "ZA",
  "south korea": "KR",
  "united arab emirates": "AE",
  uae: "AE",
  israel: "IL",
  indonesia: "ID",
  malaysia: "MY",
  philippines: "PH",
  thailand: "TH",
  vietnam: "VN",
  pakistan: "PK",
  bangladesh: "BD",
  nigeria: "NG",
  egypt: "EG",
  turkey: "TR",
  "czech republic": "CZ",
  "czechia": "CZ",
  poland: "PL",
  ukraine: "UA",
  russia: "RU",
  argentina: "AR",
  chile: "CL",
  colombia: "CO",
  peru: "PE",
  "hong kong": "HK",
  taiwan: "TW",
  "saudi arabia": "SA",
  greece: "GR",
  romania: "RO",
  hungary: "HU",
  croatia: "HR",
  "puerto rico": "PR",
};

function countryCode(country) {
  const value = String(country ?? "").trim();
  if (/^[a-z]{2}$/i.test(value)) return value.toUpperCase();
  return COUNTRY_CODES[value.toLowerCase()] ?? "";
}

function configuredColumns() {
  return readLeadColumns().map(({ apiName, label }) => ({
    key: apiName,
    label,
  }));
}

function buildLeadsQuery(columns) {
  const fields = [...new Set([
    ...columns.map(({ key }) => key),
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

export default function LeadTable() {
  const [leads, setLeads] = useState([]);
  const [columns, setColumns] = useState(() => configuredColumns());
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("Name");
  const [sortDirection, setSortDirection] = useState("asc");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
            ...connection.edges.map(({ node }) => mapLead(node, currentColumns))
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
  }, []);

  const filteredLeads = useMemo(() => {
    const term = search.trim().toLowerCase();

    const filtered = leads.filter((lead) =>
      columns.some(({ key }) =>
        String(lead[key] ?? "").toLowerCase().includes(term)
      )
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
  }, [leads, columns, search, sortKey, sortDirection]);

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
                    <td>
                      <a
                        className="lead-record-link"
                        href={`/lightning/r/Lead/${lead.Id}/view`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {lead.Name || "Unnamed Lead"}
                      </a>
                    </td>
                    {columns.filter(({ key }) => key !== "Name").map(({ key }) => (
                      <td key={key}>
                        {key === "Email" && lead[key]
                          ? <a href={`mailto:${lead[key]}`}>{lead[key]}</a>
                          : key === "Phone" && lead[key]
                            ? <a href={`tel:${lead[key]}`}>{lead[key]}</a>
                            : key === "Country" && lead[key]
                              ? <span className="lead-country"><ReactCountryFlag countryCode={countryCode(lead[key])} svg title={lead[key]} aria-label={lead[key]} />{lead[key]}</span>
                              : key === "Status"
                              ? <span className="lead-status">{lead[key] || "—"}</span>
                              : lead[key] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}   

                {visibleLeads.length === 0 && (
                  <tr>
                    <td colSpan={columns.length}>
                      <div className="lead-state">
                        {search
                          ? "No leads match your search."
                          : "No Lead records are available to display."}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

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
