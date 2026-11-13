/**
 * Side panel for the lead table, ported from the LWC dataTable sliders
 * (companyInformation and zeroClickLeadScoreSlider). It floats over the right edge
 * and shows either company information or the lead's AI insights.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Building2, Clock, ExternalLink, Globe, ListChecks, MapPin, PanelRightOpen, Sparkles, Target, X } from "lucide-react";
import { executeGraphQL } from "../../api/graphqlClient";
import { Skeleton } from "../ui/skeleton";

// Keep in step with the hover progress bar in LeadTable.css (--lead-hover-delay).
const HOVER_OPEN_DELAY = 200;
// How long the card takes to animate out before it is removed.
const PANEL_CLOSE_MS = 200;

const LEAD_DETAILS_QUERY = `
  query LeadPanelDetails($id: ID) {
    uiapi {
      query {
        Lead(where: { Id: { eq: $id } }, first: 1) {
          edges {
            node {
              Id
              Company @optional { value }
              Industry @optional { value }
              Website @optional { value }
              NumberOfEmployees @optional { value }
              AnnualRevenue @optional { value displayValue }
              Technology__c @optional { value }
              Funding_Stage__c @optional { value }
              ProductInterest__c @optional { value }
              City @optional { value }
              State @optional { value }
              Country @optional { value }
              Description @optional { value }
              LeadScore__c @optional { value }
              Next__c @optional { value }
              Conversion_Strategy__c @optional { value }
              Missing_Parameters__c @optional { value }
            }
          }
        }
      }
    }
  }`;

// Details are fetched once per lead, the first time its panel opens
const detailsCache = new Map();

function fetchLeadDetails(leadId) {
  if (!detailsCache.has(leadId)) {
    const request = executeGraphQL(LEAD_DETAILS_QUERY, { id: leadId })
      .then((data) => {
        const node = data?.uiapi?.query?.Lead?.edges?.[0]?.node;
        if (!node) throw new Error("Salesforce returned no details for this lead.");
        return Object.fromEntries(
          Object.entries(node).map(([key, field]) => [
            key,
            field && typeof field === "object"
              ? { value: field.value ?? null, displayValue: field.displayValue ?? null }
              : { value: field ?? null, displayValue: null },
          ])
        );
      })
      .catch((error) => {
        detailsCache.delete(leadId);
        throw error;
      });
    detailsCache.set(leadId, request);
  }
  return detailsCache.get(leadId);
}

function useLeadDetails(leadId) {
  const [state, setState] = useState({ leadId: null, details: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    fetchLeadDetails(leadId).then(
      (details) => {
        if (!cancelled) setState({ leadId, details, error: "" });
      },
      (error) => {
        if (!cancelled) {
          setState({
            leadId,
            details: null,
            error: error instanceof Error ? error.message : "Unable to load lead details.",
          });
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  // Ignore results that belong to the previously shown lead
  return state.leadId === leadId ? state : { leadId, details: null, error: "" };
}

/* -------------------- HELPERS -------------------- */

function text(details, key) {
  const value = details?.[key]?.value;
  return value === null || value === undefined ? "" : String(value).trim();
}

function splitMultiValue(value) {
  return value.split(";").map((item) => item.trim()).filter(Boolean);
}

export function websiteHref(website) {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

function scoreTier(score) {
  if (score < 40) return { label: "Low Quality Lead", tone: "low" };
  if (score < 70) return { label: "Warm Lead", tone: "warm" };
  if (score < 90) return { label: "High Potential", tone: "high" };
  return { label: "Hot Lead", tone: "hot" };
}

function toScore(value) {
  const score = Number(value);
  return value === "" || value === null || value === undefined || Number.isNaN(score)
    ? null
    : Math.max(0, Math.min(100, score));
}

/** "Firmographic fit:\n Score: 37\n Max: 40 ..." → [{ label, score, max }] */
function parseScoreBreakdown(value) {
  const pattern = /^\s*([A-Za-z][^:\n]*):\s*\n\s*Score:\s*(\d+(?:\.\d+)?)\s*\n\s*Max:\s*(\d+(?:\.\d+)?)/gm;
  return [...value.matchAll(pattern)].map(([, label, score, max]) => ({
    label: label.trim(),
    score: Number(score),
    max: Number(max),
  })).filter(({ max }) => max > 0);
}

/** "1. Do X (Owner: AE) [Urgency: High]\n\n2. ..." → [{ action, owner, urgency }] */
function parseNextActions(value) {
  return value
    .split(/\n+(?=\s*\d+[.)]\s)|\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const owner = item.match(/\(Owner:\s*([^)]+)\)/i)?.[1]?.trim() ?? "";
      const urgency = item.match(/\[Urgency:\s*([^\]]+)\]/i)?.[1]?.trim() ?? "";
      const action = item
        .replace(/^\d+[.)]\s*/, "")
        .replace(/\(Owner:[^)]*\)/i, "")
        .replace(/\[Urgency:[^\]]*\]/i, "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\.$/, "");
      return { action, owner, urgency };
    })
    .filter(({ action }) => action);
}

/** "Recommended channel: X\nEstimated sales cycle days: 90" → { "recommended channel": "X", ... } */
function parseStrategy(value) {
  return Object.fromEntries(
    value.split("\n").flatMap((line) => {
      const match = line.match(/^\s*([^:]+):\s*(.+)$/);
      return match ? [[match[1].trim().toLowerCase(), match[2].trim()]] : [];
    })
  );
}

/* -------------------- TABLE CELL TRIGGERS -------------------- */

/**
 * Hover (after a short delay) or click opens the panel. It stays open while the
 * pointer travels to it, and closes with ✕, Escape or a click elsewhere.
 */
function usePanelTrigger(onOpen) {
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    onMouseEnter() {
      clearTimeout(timer.current);
      timer.current = setTimeout(onOpen, HOVER_OPEN_DELAY);
    },
    onMouseLeave() {
      clearTimeout(timer.current);
    },
    onClick() {
      clearTimeout(timer.current);
      onOpen();
    },
  };
}

export function CompanyPanelTrigger({ lead, active, onOpen }) {
  const handlers = usePanelTrigger(() => onOpen({ type: "company", lead }));
  const company = String(lead.Company ?? "").trim();
  if (!company) return "—";

  return (
    <button
      type="button"
      className={`lead-panel-trigger${active ? " is-active" : ""}`}
      aria-label={`${company}, show company details`}
      aria-expanded={active}
      aria-controls="lead-side-panel"
      data-lead-panel-trigger=""
      {...handlers}
    >
      <span className="lead-panel-trigger-text">{company}</span>
      {/* <PanelRightOpen className="lead-panel-trigger-icon" size={13} aria-hidden="true" /> */}
    </button>
  );
}

export function LeadScorePanelTrigger({ lead, scoreKey, active, onOpen }) {
  const handlers = usePanelTrigger(() => onOpen({ type: "insights", lead }));
  const score = toScore(lead[scoreKey]);
  const tone = score === null ? "none" : scoreTier(score).tone;

  return (
    <button
      type="button"
      className={`lead-score-pill lead-score-${tone}${active ? " is-active" : ""}`}
      aria-label={`Lead score ${score === null ? "not set" : Math.round(score)}, show AI insights`}
      aria-expanded={active}
      aria-controls="lead-side-panel"
      data-lead-panel-trigger=""
      {...handlers}
    >
      <Sparkles size={12} aria-hidden="true" />
      {score === null ? "—" : Math.round(score)}
    </button>
  );
}

/* -------------------- PANEL CONTENT -------------------- */

function PanelLoading() {
  return (
    <div className="lead-panel-loading" role="status" aria-label="Loading lead details">
      <div className="lead-panel-loading-row">
        <Skeleton className="size-14 rounded-full" />
        <Skeleton className="h-6 w-1/2" />
      </div>
      <Skeleton className="h-4 w-1/4" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function CompanyInformation({ details, lead }) {
  const name = text(details, "Company") || String(lead.Company ?? "");
  const industry = text(details, "Industry");
  const website = text(details, "Website");
  const address = [text(details, "City"), text(details, "State"), text(details, "Country")]
    .filter(Boolean)
    .join(", ");
  const employees = details?.NumberOfEmployees?.value;
  const revenue = details?.AnnualRevenue?.displayValue || text(details, "AnnualRevenue");
  const technologies = splitMultiValue(text(details, "Technology__c"));
  const description = text(details, "Description");
  const info = [
    { label: "Company", value: name },
    { label: "Industry", value: industry },
    { label: "Address", value: address },
    { label: "Employees", value: employees ? Number(employees).toLocaleString() : "" },
    { label: "Product Interest", value: text(details, "ProductInterest__c") },
    { label: "Technology", value: technologies.join(", ") },
    { label: "Annual Revenue", value: revenue },
    { label: "Funding Stage", value: splitMultiValue(text(details, "Funding_Stage__c")).join(", ") },
  ];

  return (
    <>
      <div className="lead-panel-company">
        <span className="lead-panel-logo" aria-hidden="true">
          {name ? name.slice(0, 2).toUpperCase() : "NA"}
        </span>
        <div>
          <h3>{name || "Unknown company"}</h3>
          {address && <p className="lead-panel-location"><MapPin size={12} aria-hidden="true" />{address}</p>}
        </div>
      </div>

      {(industry || employees || revenue) && (
        <div className="lead-panel-stats">
          {industry && <div><span>Industry</span><strong>{industry}</strong></div>}
          {employees && <div><span>Employees</span><strong>{Number(employees).toLocaleString()}</strong></div>}
          {revenue && <div><span>Revenue</span><strong>{revenue}</strong></div>}
        </div>
      )}

      {description && (
        <section>
          <h4 className="lead-panel-label">Description</h4>
          <p className="lead-panel-description">{description}</p>
        </section>
      )}

      {technologies.length > 0 && (
        <div className="lead-panel-tags" aria-label="Technologies">
          {technologies.map((technology) => <span key={technology}>{technology}</span>)}
        </div>
      )}

      <section>
        <h4 className="lead-panel-label">Company Information</h4>
        <dl className="lead-panel-info">
          {info.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "—"}</dd>
            </div>
          ))}
          <div className="lead-panel-info-wide">
            <dt>Website</dt>
            <dd>
              {website
                ? <a href={websiteHref(website)} target="_blank" rel="noreferrer">{website}</a>
                : "—"}
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}

function AiInsights({ details, lead, scoreKey }) {
  const score = toScore(details?.LeadScore__c?.value) ?? toScore(lead[scoreKey]);
  const tier = score === null ? null : scoreTier(score);
  const summary = text(details, "Description");
  const breakdown = parseScoreBreakdown(text(details, "Missing_Parameters__c"));
  const actions = parseNextActions(text(details, "Next__c"));
  const strategy = parseStrategy(text(details, "Conversion_Strategy__c"));
  const strategyRows = [
    { icon: Target, label: "Channel", value: strategy["recommended channel"] },
    { icon: Sparkles, label: "Talk track", value: strategy["talk track angle"] },
    {
      icon: Clock,
      label: "Sales cycle",
      value: strategy["estimated sales cycle days"] && `${strategy["estimated sales cycle days"]} days`,
    },
  ].filter(({ value }) => value);
  const hasInsights = summary || breakdown.length || actions.length || strategyRows.length;

  return (
    <>
      <div className="lead-panel-score">
        <div>
          <p className="lead-panel-score-name">{lead.Name || "Unnamed Lead"}</p>
          {lead.Company && <p className="lead-panel-location">{lead.Company}</p>}
        </div>
        {tier && <span className={`lead-score-tier lead-score-${tier.tone}`}>{tier.label}</span>}
      </div>

      {score !== null && (
        <div className="lead-panel-meter-row">
          <strong>{Math.round(score)}<small>/100</small></strong>
          <div
            className={`lead-panel-meter lead-score-${tier.tone}`}
            role="meter"
            aria-label="Lead score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(score)}
          >
            <span style={{ width: `${score}%` }} />
          </div>
        </div>
      )}

      {!hasInsights && (
        <p className="lead-panel-description">No AI insights have been generated for this lead yet.</p>
      )}

      {summary && (
        <section>
          <h4 className="lead-panel-label">Summary</h4>
          <p className="lead-panel-description">{summary}</p>
        </section>
      )}

      {breakdown.length > 0 && (
        <section>
          <h4 className="lead-panel-label">Score Breakdown</h4>
          {breakdown.map(({ label, score: part, max }) => (
            <div className="lead-panel-breakdown" key={label}>
              <span>{label}</span>
              <span className="lead-panel-breakdown-bar">
                <span style={{ width: `${Math.min(100, (part / max) * 100)}%` }} />
              </span>
              <span>{part}/{max}</span>
            </div>
          ))}
        </section>
      )}

      {actions.length > 0 && (
        <section>
          <h4 className="lead-panel-label"><ListChecks size={13} aria-hidden="true" />Next Best Actions</h4>
          <ol className="lead-panel-actions">
            {actions.map(({ action, owner, urgency }) => (
              <li key={action}>
                <span>{action}</span>
                {(owner || urgency) && (
                  <span className="lead-panel-chips">
                    {owner && <span>{owner}</span>}
                    {urgency && <span className={`lead-urgency-${urgency.toLowerCase()}`}>{urgency}</span>}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {strategyRows.length > 0 && (
        <section>
          <h4 className="lead-panel-label">Conversion Strategy</h4>
          <div className="lead-panel-strategy">
            {strategyRows.map(({ icon: Icon, label, value }) => (
              <p key={label}>
                <Icon size={14} aria-hidden="true" />
                <span><b>{label}:</b> {value}</span>
              </p>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function OpenPanel({ panel, scoreKey, onClose }) {
  const { details, error } = useLeadDetails(panel.lead.Id);
  const website = text(details, "Website");
  const isCompany = panel.type === "company";

  return (
    <>
      <header className="lead-panel-header">
        <h2 id="lead-side-panel-title">
          <span className="lead-panel-title-icon" aria-hidden="true">
            {isCompany ? <Building2 size={15} /> : <Sparkles size={15} />}
          </span>
          {isCompany ? "Company Information" : "AI Insights"}
        </h2>
        <div className="lead-panel-header-actions">
          {isCompany && website && (
            <a
              className="lead-panel-icon-button"
              href={websiteHref(website)}
              target="_blank"
              rel="noreferrer"
              title="Visit website"
              aria-label="Visit company website"
            >
              <Globe size={16} aria-hidden="true" />
            </a>
          )}
          {!isCompany && (
            <a
              className="lead-panel-icon-button"
              href={`/lightning/r/Lead/${encodeURIComponent(panel.lead.Id)}/view`}
              target="_blank"
              rel="noreferrer"
              title="Open lead in Salesforce"
              aria-label="Open lead in Salesforce"
            >
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          )}
          <button type="button" className="lead-panel-close" onClick={onClose} aria-label="Close panel">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="lead-panel-body">
        {error
          ? <p className="lead-panel-error" role="alert">{error}</p>
          : !details
            ? <PanelLoading />
            : isCompany
              ? <CompanyInformation details={details} lead={panel.lead} />
              : <AiInsights details={details} lead={panel.lead} scoreKey={scoreKey} />}
      </div>
    </>
  );
}

/* -------------------- PANEL -------------------- */

export default function LeadSidePanel({ panel, scoreKey, onClose }) {
  const panelRef = useRef(null);
  const isOpen = Boolean(panel);
  // The last panel shown stays rendered for a moment after closing so it can animate out.
  const [shown, setShown] = useState(panel);
  if (panel && panel !== shown) setShown(panel);
  const closing = !panel && Boolean(shown);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = setTimeout(() => setShown(null), PANEL_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    // Clicking anywhere except the panel or another cell trigger closes it
    function handlePointerDown(event) {
      if (panelRef.current?.contains(event.target)) return;
      if (event.target.closest?.("[data-lead-panel-trigger]")) return;
      onClose();
    }

    // Capture phase: runs before any handler on the page can stop the click from bubbling.
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("blur", onClose);
    };
  }, [isOpen, onClose]);

  const current = panel ?? shown;
  if (!current) return null;

  // Rendered on <body> so nothing on the page can stack above it.
  return createPortal(
    <aside
      ref={panelRef}
      id="lead-side-panel"
      className={`lead-side-panel is-${current.type}${closing ? " is-closing" : ""}`}
      aria-labelledby="lead-side-panel-title"
      aria-hidden={closing || undefined}
    >
      <OpenPanel key={`${current.type}-${current.lead.Id}`} panel={current} scoreKey={scoreKey} onClose={onClose} />
    </aside>,
    document.body
  );
}
