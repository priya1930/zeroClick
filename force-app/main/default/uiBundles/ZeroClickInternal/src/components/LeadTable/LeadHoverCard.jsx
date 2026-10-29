import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Building2, Globe, LoaderCircle, MapPin, Sparkles, X } from "lucide-react";
import { getLeadInsights } from "../../api/leadRecords";

const OPEN_DELAY_MS = 150;
const CLOSE_DELAY_MS = 200;
const CARD_GAP = 8;
const VIEWPORT_MARGIN = 12;

// Shared across hover cards so moving between rows doesn't refetch.
const insightsCache = new Map();

function loadInsights(leadId) {
  if (!insightsCache.has(leadId)) {
    insightsCache.set(leadId, getLeadInsights(leadId).catch((error) => {
      insightsCache.delete(leadId);
      throw error;
    }));
  }
  return insightsCache.get(leadId);
}

/** Drops cached hover data, e.g. after the Lead table is refreshed. */
export function clearLeadHoverCache() {
  insightsCache.clear();
}

/**
 * Hover-card controller for the Lead table. `bind(leadId, variant)` returns the
 * props for a trigger element; the card stays open while the pointer is over
 * either the trigger or the card, matching the LWC dataTable slider behavior.
 */
export function useLeadHoverCard() {
  const [card, setCard] = useState(null);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);

  const cancelTimers = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
  }, []);

  const close = useCallback(() => {
    cancelTimers();
    setCard(null);
  }, [cancelTimers]);

  const scheduleClose = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setCard(null), CLOSE_DELAY_MS);
  }, []);

  const keepOpen = useCallback(() => {
    window.clearTimeout(closeTimer.current);
  }, []);

  const bind = useCallback((leadId, variant) => ({
    onMouseEnter: (event) => {
      const anchor = event.currentTarget;
      cancelTimers();
      openTimer.current = window.setTimeout(() => setCard({ leadId, variant, anchor }), OPEN_DELAY_MS);
    },
    onMouseLeave: scheduleClose,
    onFocus: (event) => {
      cancelTimers();
      setCard({ leadId, variant, anchor: event.currentTarget });
    },
    onBlur: scheduleClose,
  }), [cancelTimers, scheduleClose]);

  useEffect(() => cancelTimers, [cancelTimers]);

  return { card, bind, close, keepOpen, scheduleClose };
}

function splitItems(value) {
  const textValue = String(value ?? "").trim();
  if (!textValue) return [];
  const parts = /\r?\n/.test(textValue)
    ? textValue.split(/\r?\n+/)
    : textValue.split(/(?<=\.)\s+(?=[A-Z0-9])/);
  return parts
    .map((part) => part.trim().replace(/^(\d+[.)]|[-•*])\s*/, "").trim())
    .filter(Boolean);
}

// Missing_Parameters__c is either a JSON array of names or a multi-line scoring
// breakdown; only the array form is shown as a list.
function missingParameterItems(value) {
  const textValue = String(value ?? "").trim();
  if (!textValue.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(textValue);
    return Array.isArray(parsed) ? parsed.map((item) => String(item).trim()).filter(Boolean) : null;
  } catch {
    return null;
  }
}

// Thresholds and wording from the LWC zeroClickLeadScoreSlider.
function scoreBand(score) {
  if (score >= 70) return { tone: "high", color: "#147233", label: `High Potential — ${score}`, description: "Strong fit for conversion. Strong engagement signals." };
  if (score >= 40) return { tone: "medium", color: "#f59e0b", label: `Medium Potential — ${score}`, description: "Moderate fit. Nurture required before conversion." };
  return { tone: "low", color: "#ef4444", label: `Low Potential — ${score}`, description: "Weak signals. Significant nurturing needed." };
}

function formatNumber(value, options) {
  return value === null || value === undefined ? "" : new Intl.NumberFormat(undefined, options).format(value);
}

function websiteHref(website) {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

function Detail({ label, children }) {
  if (!children) return null;
  return (
    <div className="lead-hover-detail">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function InsightList({ title, items }) {
  if (!items.length) return null;
  return (
    <div className="lead-hover-insight">
      <h4>{title}</h4>
      <ul>
        {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
      </ul>
    </div>
  );
}

function CompanySection({ lead }) {
  const location = [lead.city, lead.state, lead.country].filter(Boolean).join(", ");
  const technologies = lead.technology.split(";").map((item) => item.trim()).filter(Boolean);
  const employees = lead.employees ?? lead.workforceSize;
  const hasDetails = lead.industry || employees !== null || lead.annualRevenue !== null || location
    || lead.website || lead.productInterest || technologies.length || lead.description;

  return (
    <section className="lead-hover-section" aria-label="Company information">
      <h3><Building2 size={15} aria-hidden="true" />{lead.company || "Company not provided"}</h3>
      {!hasDetails && <p className="lead-hover-muted">No company details are recorded on this Lead.</p>}
      <dl className="lead-hover-details">
        <Detail label="Industry">{lead.industry}</Detail>
        <Detail label="Employees">{formatNumber(employees)}</Detail>
        <Detail label="Annual revenue">{formatNumber(lead.annualRevenue, { notation: "compact", maximumFractionDigits: 1 })}</Detail>
        <Detail label="Product interest">{lead.productInterest}</Detail>
      </dl>
      {location && <p className="lead-hover-line"><MapPin size={14} aria-hidden="true" />{location}</p>}
      {lead.website && (
        <p className="lead-hover-line">
          <Globe size={14} aria-hidden="true" />
          <a href={websiteHref(lead.website)} target="_blank" rel="noreferrer">{lead.website}</a>
        </p>
      )}
      {technologies.length > 0 && (
        <div className="lead-hover-tags" aria-label="Technology">
          {technologies.map((technology) => <span key={technology}>{technology}</span>)}
        </div>
      )}
      {lead.description && <p className="lead-hover-description">{lead.description}</p>}
    </section>
  );
}

function ScoreSection({ lead }) {
  const hasScore = lead.leadScore !== null && lead.leadScore > 0;
  const score = hasScore ? Math.max(0, Math.min(100, Math.round(lead.leadScore))) : 0;
  const band = scoreBand(score);
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const nextActions = splitItems(lead.nextActions);
  const missingList = missingParameterItems(lead.missingParameters);
  const missingText = missingList ? "" : lead.missingParameters.trim();
  const missing = missingList ?? [];
  const strategy = splitItems(lead.conversionStrategy);
  const categories = lead.leadCategory.split(";").map((item) => item.trim()).filter(Boolean);

  return (
    <>
      <section className="lead-hover-section" aria-label="Lead score">
        <h3>Lead Score</h3>
        {hasScore ? (
          <div className="lead-hover-score">
            <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`Lead score ${score} out of 100`}>
              <circle cx="34" cy="34" r={radius} fill="none" stroke="#e5e7eb" strokeWidth="7" />
              <circle
                cx="34" cy="34" r={radius} fill="none" stroke={band.color} strokeWidth="7" strokeLinecap="round"
                strokeDasharray={circumference} strokeDashoffset={circumference - (score / 100) * circumference}
                transform="rotate(-90 34 34)"
              />
              <text x="34" y="39" textAnchor="middle" className="lead-hover-score-number" fill={band.color}>{score}</text>
            </svg>
            <div>
              <p className={`lead-hover-score-label is-${band.tone}`}>{band.label}</p>
              <p className="lead-hover-muted">{band.description}</p>
              {categories.length > 0 && (
                <div className="lead-hover-tags">
                  {categories.map((category) => <span key={category}>{category}</span>)}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="lead-hover-muted">This Lead has not been scored yet.</p>
        )}
      </section>

      <section className="lead-hover-section" aria-label="AI insights">
        <h3><Sparkles size={15} aria-hidden="true" />AI Insights</h3>
        {nextActions.length || missing.length || missingText || strategy.length ? (
          <>
            <InsightList title="Next actions" items={nextActions} />
            <InsightList title="Missing parameters" items={missing} />
            {missingText && (
              <div className="lead-hover-insight">
                <h4>Missing parameters</h4>
                <p className="lead-hover-pre">{missingText}</p>
              </div>
            )}
            <InsightList title="Conversion strategy" items={strategy} />
          </>
        ) : (
          <p className="lead-hover-muted">No AI insights are available for this Lead yet.</p>
        )}
      </section>
    </>
  );
}

export default function LeadHoverCard({ leadId, variant, anchor, onMouseEnter, onMouseLeave, onClose }) {
  const cardRef = useRef(null);
  const [state, setState] = useState({ leadId: "", lead: null, error: "" });
  const [position, setPosition] = useState(null);

  useEffect(() => {
    let active = true;
    loadInsights(leadId)
      .then((lead) => {
        if (active) setState({ leadId, lead, error: "" });
      })
      .catch((cause) => {
        if (active) setState({ leadId, lead: null, error: cause instanceof Error ? cause.message : "Unable to load Lead details." });
      });
    return () => {
      active = false;
    };
  }, [leadId]);

  const reposition = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    // The row was re-rendered away (page, sort, search or refresh changed).
    if (!anchor?.isConnected) {
      onClose();
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let left = rect.right + CARD_GAP;
    if (left + width > viewportWidth - VIEWPORT_MARGIN) left = rect.left - width - CARD_GAP;
    if (left < VIEWPORT_MARGIN) left = Math.min(Math.max(rect.left, VIEWPORT_MARGIN), viewportWidth - width - VIEWPORT_MARGIN);

    let top = rect.top;
    if (left >= rect.left && left < rect.right) top = rect.bottom + CARD_GAP; // placed below the anchor
    if (top + height > viewportHeight - VIEWPORT_MARGIN) top = viewportHeight - height - VIEWPORT_MARGIN;
    top = Math.max(VIEWPORT_MARGIN, top);

    setPosition({ top, left: Math.max(VIEWPORT_MARGIN, left) });
  }, [anchor, onClose]);

  useLayoutEffect(() => {
    reposition();
  }, [reposition, state]);

  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reposition);
    };
    function handleKey(event) {
      if (event.key === "Escape") onClose();
    }
    function handlePointerDown(event) {
      if (!cardRef.current?.contains(event.target) && !anchor?.contains(event.target)) onClose();
    }
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    document.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [anchor, onClose, reposition]);

  const lead = state.leadId === leadId ? state.lead : null;
  const error = state.leadId === leadId ? state.error : "";
  const loading = !lead && !error;
  const initials = (lead?.name || "?").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return createPortal(
    <div
      ref={cardRef}
      className={`lead-hover-card is-${variant}`}
      role="dialog"
      aria-label={lead ? `${lead.name} details` : "Lead details"}
      style={position ? { top: position.top, left: position.left } : { visibility: "hidden", top: 0, left: 0 }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <button type="button" className="lead-hover-close" onClick={onClose} aria-label="Close Lead details">
        <X size={15} />
      </button>

      {loading && (
        <p className="lead-hover-state" role="status">
          <LoaderCircle size={16} className="lead-action-spinner" /> Loading Lead details…
        </p>
      )}
      {error && <p className="lead-hover-state is-error" role="alert">{error}</p>}

      {lead && (
        <>
          <header className="lead-hover-header">
            <span className="lead-hover-avatar" aria-hidden="true">{initials}</span>
            <div>
              <h2>{lead.name || "Unnamed Lead"}</h2>
              <p>{[lead.title, lead.company].filter(Boolean).join(" · ") || "No title or company"}</p>
              <p className="lead-hover-meta">
                {lead.status && <span className="lead-status">{lead.status}</span>}
                {lead.ownerName && <span>Owner: {lead.ownerName}</span>}
              </p>
            </div>
          </header>
          {variant !== "score" && <CompanySection lead={lead} />}
          {variant !== "company" && <ScoreSection lead={lead} />}
        </>
      )}
    </div>,
    document.body
  );
}
