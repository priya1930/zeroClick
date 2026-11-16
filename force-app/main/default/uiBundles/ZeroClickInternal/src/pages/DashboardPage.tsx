import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import {
	ArrowDownRight,
	ArrowRight,
	ArrowUpRight,
	BadgeCheck,
	BrainCircuit,
	CalendarDays,
	ExternalLink,
	Filter,
	Flame,
	Gauge,
	LineChart,
	ListFilter,
	Pencil,
	Plus,
	RefreshCw,
	Search,
	Sparkles,
	Target,
	TrendingUp,
	UsersRound,
	type LucideIcon,
} from "lucide-react";
import {
	HOT_SCORE,
	loadInsights,
	loadKpis,
	loadNavigatorLeads,
	loadPerformance,
	NAVIGATOR_PAGE_SIZE,
	type Insights,
	type Kpi,
	type KpiKey,
	type NavigatorFilters,
	type NavigatorLead,
	type NavigatorPeriod,
	type PerformancePoint,
	type PerformanceRange,
} from "../api/dashboard";
import { leadActionRequest } from "../api/salesforce";
import { loadCurrentUser } from "../api/userProfile";
import LeadRecordForm from "../components/LeadTable/LeadRecordForm";
import Loader from "../components/Loader";
import SelectMenu, { type SelectOption } from "../components/SelectMenu";
import "./DashboardPage.css";

/* ==================== helpers ==================== */

const numberFormat = new Intl.NumberFormat();

function formatCount(value: number): string {
	return numberFormat.format(Math.round(value));
}

function formatPercent(value: number): string {
	// Small shares keep two significant digits (0.012%), so they never read as zero.
	if (value > 0 && value < 1) return `${Number(value.toPrecision(2))}%`;
	return `${value.toFixed(value >= 10 || Number.isInteger(value) ? 0 : 1)}%`;
}

function formatChange(change: number, unit: "%" | " pts"): string {
	const size = Math.abs(change);
	if (unit === "%" && size >= 1000) return ">999%";
	return `${size.toFixed(size >= 10 ? 0 : 1)}${unit}`;
}

/** Compact axis numbers: 1.2k, 45k, 1.1M. */
function formatAxis(value: number): string {
	if (value >= 1_000_000) return `${+(value / 1_000_000).toFixed(1)}M`;
	if (value >= 1_000) return `${+(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
	return String(Math.round(value));
}

function greeting(now = new Date()): string {
	const hour = now.getHours();
	if (hour < 12) return "Good morning";
	if (hour < 17) return "Good afternoon";
	return "Good evening";
}

function errorText(cause: unknown, fallback: string): string {
	return cause instanceof Error ? cause.message : fallback;
}

/** Width of an element, kept current as it resizes. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
	const ref = useRef<T | null>(null);
	const [width, setWidth] = useState(0);
	useEffect(() => {
		const element = ref.current;
		if (!element) return undefined;
		setWidth(element.clientWidth);
		const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return [ref, width];
}

/** A rounded "nice" maximum for an axis, with 4 even steps. */
function niceMax(value: number): number {
	if (value <= 4) return 4;
	const magnitude = 10 ** Math.floor(Math.log10(value));
	const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate * 4 >= value) ?? magnitude * 10;
	return step * 4;
}

/* ==================== small charts ==================== */

/**
 * A smooth curve through every point (monotone cubic, like d3's curveMonotoneX): it bends
 * between points but never overshoots them, so it cannot dip below zero or invent a peak.
 */
function smoothPath(points: [number, number][]): string {
	const count = points.length;
	if (count === 0) return "";
	if (count < 3) return points.map(([px, py], index) => `${index ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
	const widths: number[] = [];
	const slopes: number[] = [];
	for (let index = 0; index < count - 1; index += 1) {
		widths[index] = points[index + 1][0] - points[index][0] || 1e-6;
		slopes[index] = (points[index + 1][1] - points[index][1]) / widths[index];
	}
	const tangents: number[] = [slopes[0]];
	for (let index = 1; index < count - 1; index += 1) {
		const before = slopes[index - 1];
		const after = slopes[index];
		tangents[index] = before * after <= 0
			? 0
			: (3 * (widths[index - 1] + widths[index]))
				/ ((2 * widths[index] + widths[index - 1]) / before + (widths[index] + 2 * widths[index - 1]) / after);
	}
	tangents[count - 1] = slopes[count - 2];
	let path = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
	for (let index = 0; index < count - 1; index += 1) {
		const [x0, y0] = points[index];
		const [x1, y1] = points[index + 1];
		const third = widths[index] / 3;
		path += ` C${(x0 + third).toFixed(1)},${(y0 + tangents[index] * third).toFixed(1)} ${(x1 - third).toFixed(1)},${(y1 - tangents[index + 1] * third).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
	}
	return path;
}

/**
 * Trend line for a KPI card: 8 weekly values as a smooth area, the latest week marked with a
 * glowing dot. Drawn at the card's real pixel size, so curves and dots are never stretched.
 * Hover (or touch) shows each week's value; the card's own number stays the headline.
 */
function Sparkline({ values, format, label }: { values: number[]; format: (value: number) => string; label: string }) {
	const [frameRef, width] = useWidth<HTMLSpanElement>();
	const [active, setActive] = useState<number | null>(null);
	const gradientId = useId().replace(/:/g, "");
	const height = 32;
	const pad = { top: 6, right: 6, bottom: 3, left: 4 };
	const max = Math.max(...values, 0);
	const plotWidth = Math.max(0, width - pad.left - pad.right);
	const x = (index: number) => pad.left + (values.length > 1 ? (index / (values.length - 1)) * plotWidth : plotWidth / 2);
	const y = (value: number) => (max > 0 ? pad.top + (1 - value / max) * (height - pad.top - pad.bottom) : height - pad.bottom);
	const coords = values.map((value, index) => [x(index), y(value)] as [number, number]);
	const line = smoothPath(coords);
	const last = coords[coords.length - 1];
	const marked = active ?? values.length - 1;

	function pick(clientX: number, element: Element) {
		if (values.length < 2 || plotWidth <= 0) return;
		const ratio = (clientX - element.getBoundingClientRect().left - pad.left) / plotWidth;
		setActive(Math.min(values.length - 1, Math.max(0, Math.round(ratio * (values.length - 1)))));
	}

	const weeksAgo = active === null ? 0 : values.length - 1 - active;

	return (
		<span className="dash-sparkline" ref={frameRef}>
			{width > 0 && values.length >= 2 && (
				<svg
					width={width}
					height={height}
					aria-hidden="true"
					onMouseMove={(event) => pick(event.clientX, event.currentTarget)}
					onMouseLeave={() => setActive(null)}
					onTouchStart={(event) => pick(event.touches[0].clientX, event.currentTarget)}
					onTouchMove={(event) => pick(event.touches[0].clientX, event.currentTarget)}
					onTouchEnd={() => setActive(null)}
				>
					<defs>
						<linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
							<stop offset="0%" stopColor="var(--dash-series)" stopOpacity="0.34" />
							<stop offset="100%" stopColor="var(--dash-series)" stopOpacity="0" />
						</linearGradient>
					</defs>
					<path d={`${line} L${last[0].toFixed(1)},${height} L${coords[0][0].toFixed(1)},${height} Z`} fill={`url(#${gradientId})`} />
					<path d={line} fill="none" stroke="var(--dash-series)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
					{active !== null && (
						<line className="dash-spark-guide" x1={coords[active][0]} x2={coords[active][0]} y1={coords[active][1]} y2={height} />
					)}
					<circle className="dash-spark-glow" cx={coords[marked][0]} cy={coords[marked][1]} r="7" />
					<circle className="dash-spark-dot" cx={coords[marked][0]} cy={coords[marked][1]} r="3.5" />
				</svg>
			)}
			{active !== null && (
				<span className="dash-spark-tip" style={{ left: Math.min(Math.max(coords[active][0], 44), Math.max(44, width - 44)) }}>
					<strong>{format(values[active])}</strong>
					{weeksAgo === 0 ? "this week" : weeksAgo === 1 ? "last week" : `${weeksAgo} weeks ago`}
				</span>
			)}
			<span className="dash-sr-only">{label} over the last {values.length} weeks: {values.map(format).join(", ")}</span>
		</span>
	);
}

/** Leads created per day/week/month: area chart with a crosshair tooltip (mouse, touch and arrow keys). */
function PerformanceChart({ points }: { points: PerformancePoint[] }) {
	const [frameRef, width] = useWidth<HTMLDivElement>();
	const [active, setActive] = useState<number | null>(null);
	const gradientId = useId().replace(/:/g, "");
	const height = 212;
	const margin = { top: 16, right: 14, bottom: 28, left: 44 };
	const plotWidth = Math.max(0, width - margin.left - margin.right);
	const plotHeight = height - margin.top - margin.bottom;
	const max = niceMax(Math.max(...points.map(({ value }) => value), 0));
	const x = (index: number) => margin.left + (points.length > 1 ? (index / (points.length - 1)) * plotWidth : plotWidth / 2);
	const y = (value: number) => margin.top + plotHeight - (value / max) * plotHeight;
	const line = smoothPath(points.map(({ value }, index) => [x(index), y(value)]));
	const area = points.length ? `${line} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z` : "";
	// About 6 date labels whatever the range.
	const labelEvery = Math.max(1, Math.ceil(points.length / 6));
	const ticks = [0, 1, 2, 3, 4].map((step) => (max / 4) * step);
	const total = points.reduce((sum, { value }) => sum + value, 0);
	const peak = points.reduce((best, point, index) => (point.value > (points[best]?.value ?? -1) ? index : best), 0);

	function pick(clientX: number, element: Element) {
		if (!points.length || plotWidth <= 0) return;
		const left = element.getBoundingClientRect().left;
		const ratio = (clientX - left - margin.left) / plotWidth;
		setActive(Math.min(points.length - 1, Math.max(0, Math.round(ratio * (points.length - 1)))));
	}

	function handleKey(event: KeyboardEvent<SVGSVGElement>) {
		if (!points.length) return;
		if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
			event.preventDefault();
			const step = event.key === "ArrowRight" ? 1 : -1;
			setActive((current) => Math.min(points.length - 1, Math.max(0, (current ?? (step > 0 ? -1 : points.length)) + step)));
		} else if (event.key === "Escape") {
			setActive(null);
		}
	}

	const shown = active !== null ? points[active] : null;
	const previous = active !== null && active > 0 ? points[active - 1].value : null;
	const change = shown && previous !== null
		? previous > 0 ? ((shown.value - previous) / previous) * 100 : shown.value > 0 ? Infinity : 0
		: null;
	const tooltipLeft = active !== null ? Math.min(Math.max(x(active), 70), Math.max(70, width - 70)) : 0;

	return (
		<div className="dash-chart" ref={frameRef}>
			{width > 0 && (
				<svg
					width={width}
					height={height}
					role="img"
					tabIndex={0}
					aria-label={`Leads created: ${formatCount(total)} in total, highest ${formatCount(points[peak]?.value ?? 0)} on ${points[peak]?.detail ?? ""}. Use the arrow keys to read each value.`}
					onMouseMove={(event) => pick(event.clientX, event.currentTarget)}
					onMouseLeave={() => setActive(null)}
					onTouchStart={(event) => pick(event.touches[0].clientX, event.currentTarget)}
					onTouchMove={(event) => pick(event.touches[0].clientX, event.currentTarget)}
					onKeyDown={handleKey}
					onBlur={() => setActive(null)}
				>
					<defs>
						<linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
							<stop offset="0%" stopColor="var(--dash-series)" stopOpacity="0.42" />
							<stop offset="70%" stopColor="var(--dash-series)" stopOpacity="0.12" />
							<stop offset="100%" stopColor="var(--dash-series)" stopOpacity="0.02" />
						</linearGradient>
					</defs>
					{ticks.map((tick) => (
						<g key={tick}>
							<line className="dash-gridline" x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} />
							<text className="dash-axis" x={margin.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">{formatAxis(tick)}</text>
						</g>
					))}
					{points.map((point, index) => (index === points.length - 1 || (index % labelEvery === 0 && points.length - 1 - index >= Math.ceil(labelEvery / 2) + 1)) && (
						<text key={point.detail} className="dash-axis" x={x(index)} y={height - 8} textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}>
							{point.label}
						</text>
					))}
					<path d={area} fill={`url(#${gradientId})`} />
					<path d={line} fill="none" stroke="var(--dash-series)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
					{/* Dashed guide from the hovered point down to the axis. */}
					{active !== null && (
						<line className="dash-crosshair" x1={x(active)} x2={x(active)} y1={y(points[active].value)} y2={y(0)} />
					)}
					{active !== null && <circle className="dash-point-halo" cx={x(active)} cy={y(points[active].value)} r="11" />}
					{points.length <= 31 && points.map((point, index) => (
						<circle key={point.detail} cx={x(index)} cy={y(point.value)} r={active === index ? 6 : 4} className={`dash-point${active === index ? " is-active" : ""}`} />
					))}
				</svg>
			)}
			{shown && (
				<div className="dash-tooltip" style={{ left: tooltipLeft, top: Math.max(66, y(shown.value) - 14), ["--caret-x" as string]: `${x(active ?? 0) - tooltipLeft}px` }} role="status">
					<strong>{formatCount(shown.value)} Lead{shown.value === 1 ? "" : "s"}</strong>
					{change !== null && (
						<span className={`dash-tooltip-change ${change > 0 ? "is-up" : change < 0 ? "is-down" : "is-flat"}`}>
							{change > 0 ? "↑" : change < 0 ? "↓" : "→"}{" "}
							{change === Infinity ? "up from 0" : `${Math.abs(change).toFixed(Math.abs(change) >= 100 ? 0 : 1)}%`}
							<span className="dash-sr-only"> from the previous period</span>
						</span>
					)}
					<span className="dash-tooltip-date">{shown.detail}</span>
				</div>
			)}
			{/* The same numbers as a table, for screen readers. */}
			<table className="dash-sr-only">
				<caption>Leads created per period</caption>
				<thead><tr><th scope="col">Period</th><th scope="col">Leads</th></tr></thead>
				<tbody>{points.map((point) => <tr key={point.detail}><th scope="row">{point.detail}</th><td>{point.value}</td></tr>)}</tbody>
			</table>
		</div>
	);
}

/* ==================== cards ==================== */

const KPI_META: Record<KpiKey, { label: string; icon: LucideIcon; tone: string; unit: "%" | " pts"; percent?: boolean }> = {
	total: { label: "Total Leads", icon: UsersRound, tone: "is-accent", unit: "%" },
	qualified: { label: "Qualified Leads", icon: BadgeCheck, tone: "is-success", unit: "%" },
	conversion: { label: "Conversion Rate", icon: TrendingUp, tone: "is-warning", unit: " pts", percent: true },
	scored: { label: "AI-Scored Leads", icon: BrainCircuit, tone: "is-info", unit: "%" },
};

function KpiCard({ kpi, index }: { kpi: Kpi; index: number }) {
	const meta = KPI_META[kpi.key];
	const Icon = meta.icon;
	const up = (kpi.change ?? 0) >= 0;
	return (
		<article className={`dash-card dash-kpi ${meta.tone}`} style={{ animationDelay: `${index * 60}ms` }}>
			<span className="dash-kpi-icon" aria-hidden="true"><Icon size={22} /></span>
			<div className="dash-kpi-body">
				<h3>{meta.label}</h3>
				<p className="dash-kpi-value">
					{meta.percent ? formatPercent(kpi.value) : formatCount(kpi.value)}
					{kpi.change !== null && (
						<span className={`dash-change ${up ? "is-up" : "is-down"}`} title="Last 30 days compared with the 30 days before">
							{up ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}
							<span className="dash-sr-only">{up ? "up" : "down"} </span>
							{formatChange(kpi.change, meta.unit)}
							<span className="dash-sr-only"> vs previous 30 days</span>
						</span>
					)}
				</p>
			</div>
			<Sparkline
				values={kpi.trend}
				label={meta.label}
				format={(value) => (meta.percent ? formatPercent(value) : formatCount(value))}
			/>
		</article>
	);
}

function CardState({ loading, error, onRetry, children }: { loading: boolean; error: string; onRetry: () => void; children: ReactNode }) {
	if (loading) return <Loader size="sm" label="Loading from Salesforce…" />;
	if (error) {
		return (
			<div className="dash-error" role="alert">
				<span>{error}</span>
				<button type="button" className="dash-link-button" onClick={onRetry}><RefreshCw size={13} aria-hidden="true" />Retry</button>
			</div>
		);
	}
	return <>{children}</>;
}

/**
 * Total → Qualified → Converted as a 3D funnel with a legend. The funnel shape is an
 * illustration (equal bands, like the reference); the legend carries the real numbers and each
 * stage's share of all leads. Hovering a band or a legend row highlights the pair.
 */
const FUNNEL_BANDS = [
	// Half-widths and heights in a 200 × 176 drawing.
	{ top: 24, bottom: 74, topHalf: 92, bottomHalf: 66 },
	{ top: 82, bottom: 122, topHalf: 62, bottomHalf: 44 },
	{ top: 130, bottom: 160, topHalf: 40, bottomHalf: 22 },
];

function bandPath({ top, bottom, topHalf, bottomHalf }: (typeof FUNNEL_BANDS)[number]): string {
	const cx = 100;
	const topRy = topHalf * 0.17;
	const bottomRy = bottomHalf * 0.17;
	// Down the left side, round the front of the bottom edge, up the right side, round the front of the top edge.
	return `M${cx - topHalf},${top} L${cx - bottomHalf},${bottom} A${bottomHalf},${bottomRy} 0 0 0 ${cx + bottomHalf},${bottom} L${cx + topHalf},${top} A${topHalf},${topRy} 0 0 1 ${cx - topHalf},${top} Z`;
}

function Funnel({ total, qualified, converted }: { total: number; qualified: number; converted: number }) {
	const [active, setActive] = useState<number | null>(null);
	const gradientBase = useId().replace(/:/g, "");
	const stages = [
		{ label: "Total Leads", value: total },
		{ label: "Qualified", value: qualified },
		{ label: "Converted", value: converted },
	];
	return (
		<div className={`dash-funnel${active !== null ? " has-active" : ""}`}>
			<svg className="dash-funnel-art" viewBox="0 0 200 176" aria-hidden="true" onMouseLeave={() => setActive(null)}>
				<defs>
					{FUNNEL_BANDS.map((_, index) => (
						<linearGradient key={index} id={`${gradientBase}-${index}`} className={`dash-funnel-tone is-${index + 1}`} x1="0" x2="1" y1="0" y2="0">
							<stop offset="0%" className="is-light" />
							<stop offset="45%" className="is-base" />
							<stop offset="100%" className="is-dark" />
						</linearGradient>
					))}
				</defs>
				{/* Drawn bottom-up so each band's rim tucks under the band above it. */}
				{FUNNEL_BANDS.map((band, index) => ({ band, index })).reverse().map(({ band, index }) => (
					<g
						key={index}
						className={`dash-funnel-band is-${index + 1}${active === index ? " is-active" : ""}`}
						style={{ animationDelay: `${index * 110}ms` }}
						onMouseEnter={() => setActive(index)}
					>
						<path d={bandPath(band)} fill={`url(#${gradientBase}-${index})`} />
						<ellipse className="dash-funnel-rim" cx="100" cy={band.top} rx={band.topHalf} ry={band.topHalf * 0.17} />
						{index === 0 && <ellipse className="dash-funnel-mouth" cx="100" cy={band.top} rx={band.topHalf - 7} ry={band.topHalf * 0.17 - 3} />}
					</g>
				))}
			</svg>
			<ul className="dash-funnel-legend">
				{stages.map(({ label, value }, index) => {
					const share = total > 0 ? (value / total) * 100 : 0;
					return (
						<li
							key={label}
							className={`dash-funnel-item is-${index + 1}${active === index ? " is-active" : ""}`}
							onMouseEnter={() => setActive(index)}
							onMouseLeave={() => setActive(null)}
						>
							<span className="dash-funnel-dot" aria-hidden="true" />
							<span className="dash-funnel-label">{label}</span>
							<strong>{formatCount(value)}</strong>
							{index > 0 && <small>{formatPercent(share)} of total</small>}
						</li>
					);
				})}
			</ul>
		</div>
	);
}

/* ==================== lead navigator ==================== */

const SCORE_FILTERS = [0, 50, HOT_SCORE, 90];
const PERIOD_OPTIONS: { value: NavigatorPeriod; label: string }[] = [
	{ value: "all", label: "All time" },
	{ value: "month", label: "This month" },
	{ value: "30d", label: "Last 30 days" },
	{ value: "year", label: "This year" },
];

function scoreTone(score: number | null): string {
	if (score === null) return "is-none";
	if (score >= HOT_SCORE) return "is-hot";
	if (score >= 40) return "is-warm";
	return "is-cold";
}

function statusTone(status: string): string {
	const value = status.toLowerCase();
	if (value.includes("unqualified") || value.includes("lost") || value.includes("closed - not")) return "is-danger";
	if (value.includes("qualified") || value.includes("converted")) return "is-success";
	if (value.includes("contact") || value.includes("working")) return "is-info";
	if (value.includes("engaged") || value.includes("nurtur")) return "is-accent";
	return "is-neutral";
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function recordUrl(id: string): string {
	const orgUrl = (globalThis as { SFDC_ENV?: { orgUrl?: string } }).SFDC_ENV?.orgUrl ?? "";
	return `${orgUrl}/lightning/r/Lead/${encodeURIComponent(id)}/view`;
}

/** Lead count shown next to "All leads" (every status added up), or nothing while loading. */
function totalOpenLabel(insights: Insights | null): string | undefined {
	if (!insights) return undefined;
	return formatCount(insights.statuses.reduce((sum, { count }) => sum + count, 0));
}

/* ==================== page ==================== */

type LoadState<T> = { data: T | null; loading: boolean; error: string };

function useLoad<T>(load: () => Promise<T>, deps: unknown[]): [LoadState<T>, () => void] {
	const [state, setState] = useState<LoadState<T>>({ data: null, loading: true, error: "" });
	const [version, setVersion] = useState(0);
	useEffect(() => {
		let active = true;
		setState((current) => ({ ...current, loading: true, error: "" }));
		load()
			.then((data) => { if (active) setState({ data, loading: false, error: "" }); })
			.catch((cause) => { if (active) setState({ data: null, loading: false, error: errorText(cause, "Unable to load from Salesforce.") }); });
		return () => { active = false; };
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [...deps, version]);
	return [state, useCallback(() => setVersion((current) => current + 1), [])];
}

type Notice = { message: string; variant: "success" | "error" };

export default function DashboardPage() {
	const navigate = useNavigate();
	const [firstName, setFirstName] = useState("");
	const [range, setRange] = useState<PerformanceRange>("7D");
	const [filters, setFilters] = useState<NavigatorFilters>({ status: "", minScore: 0, period: "all", search: "" });
	const [searchText, setSearchText] = useState("");
	const [access, setAccess] = useState({ canCreate: false, canEdit: false });
	const [formId, setFormId] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [refreshKey, setRefreshKey] = useState(0);

	const [kpis, retryKpis] = useLoad(() => loadKpis(), [refreshKey]);
	const [performance, retryPerformance] = useLoad(() => loadPerformance(range), [range, refreshKey]);
	const [insights, retryInsights] = useLoad<Insights>(() => loadInsights(), [refreshKey]);
	const [navigator, retryNavigator] = useLoad(() => loadNavigatorLeads(filters), [filters, refreshKey]);

	useEffect(() => {
		let active = true;
		loadCurrentUser()
			.then((me) => { if (active) setFirstName(String(me.name ?? "").trim().split(/\s+/)[0] ?? ""); })
			.catch(() => undefined);
		leadActionRequest<{ canCreate?: boolean; canEdit?: boolean }>("access", "GET")
			.then((result) => { if (active) setAccess({ canCreate: Boolean(result?.canCreate), canEdit: Boolean(result?.canEdit) }); })
			.catch(() => undefined);
		return () => { active = false; };
	}, []);

	// Search as you type, 350 ms after the last key.
	useEffect(() => {
		const timer = window.setTimeout(() => {
			setFilters((current) => (current.search === searchText ? current : { ...current, search: searchText }));
		}, 350);
		return () => window.clearTimeout(timer);
	}, [searchText]);

	useEffect(() => {
		if (!notice) return undefined;
		const timer = window.setTimeout(() => setNotice(null), 5000);
		return () => window.clearTimeout(timer);
	}, [notice]);

	const kpiByKey = useMemo(() => new Map((kpis.data ?? []).map((kpi) => [kpi.key, kpi])), [kpis.data]);
	const conversion = kpiByKey.get("conversion");
	const STATUS_DOTS: Record<string, string> = {
		"is-success": "var(--zc-success)",
		"is-info": "var(--zc-info)",
		"is-danger": "var(--zc-danger)",
		"is-accent": "var(--zc-accent)",
		"is-neutral": "var(--zc-text-subtle)",
	};
	const statusOptions: SelectOption<string>[] = [
		{ value: "", label: "All leads", meta: totalOpenLabel(insights.data) },
		...(insights.data?.statuses ?? []).map(({ status, count }) => ({
			value: status,
			label: status,
			meta: formatCount(count),
			dot: STATUS_DOTS[statusTone(status)],
		})),
	];
	const scoreOptions: SelectOption<number>[] = SCORE_FILTERS.map((score) => ({
		value: score,
		label: score ? `${score}+${score === HOT_SCORE ? " (hot)" : ""}` : "Any score",
	}));
	const periodOptions: SelectOption<NavigatorPeriod>[] = PERIOD_OPTIONS.map(({ value, label }) => ({ value, label }));
	const qualifiedCount = insights.data?.statuses.find(({ status }) => status.toLowerCase() === "qualified")?.count ?? 0;
	const totalCount = insights.data?.statuses.reduce((sum, { count }) => sum + count, 0) ?? 0;

	return (
		<main className="dash-page" aria-labelledby="dash-title">
			<section className="dash-hero">
				<div className="dash-hero-text">
					<span className="dash-eyebrow"><Sparkles size={13} aria-hidden="true" />Dashboard</span>
					<h1 id="dash-title">{greeting()}{firstName ? `, ${firstName}` : ""}!</h1>
					<p>Your lead pipeline at a glance, live from Salesforce.</p>
					<div className="dash-hero-actions">
						<a href="#dash-insights" className="dash-button is-primary">
							Explore insights<ArrowRight size={15} aria-hidden="true" />
						</a>
						{/* <Link to="/leads" className="dash-button">Open leads</Link> */}
					</div>
				</div>
				{/* Decorative: soft rings in the theme colour. */}
				<div className="dash-hero-art" aria-hidden="true">
					<span className="dash-orb" />
					<span className="dash-ring is-one" />
					<span className="dash-ring is-two" />
				</div>
			</section>

			<section className="dash-kpis" aria-label="Key numbers">
				{kpis.loading && !kpis.data && [0, 1, 2, 3].map((index) => <div key={index} className="dash-card dash-kpi is-skeleton" aria-hidden="true" />)}
				{kpis.error && <div className="dash-card dash-kpis-error"><CardState loading={false} error={kpis.error} onRetry={retryKpis}>{null}</CardState></div>}
				{kpis.data?.map((kpi, index) => <KpiCard key={kpi.key} kpi={kpi} index={index} />)}
			</section>

			<div className="dash-grid">
				<section className="dash-card dash-performance" aria-labelledby="dash-performance-title">
					<header className="dash-card-head">
						<h2 id="dash-performance-title"><LineChart size={18} aria-hidden="true" />Lead Performance</h2>
						<div className="dash-segmented" role="group" aria-label="Time range">
							{(["7D", "30D", "90D", "1Y"] as PerformanceRange[]).map((option) => (
								<button key={option} type="button" className={range === option ? "is-active" : ""} aria-pressed={range === option} onClick={() => setRange(option)}>
									{option}
								</button>
							))}
						</div>
					</header>
					<p className="dash-card-sub">Leads created {range === "1Y" ? "per month" : range === "90D" ? "per week" : "per day"}</p>
					<CardState loading={performance.loading} error={performance.error} onRetry={retryPerformance}>
						{performance.data && <PerformanceChart points={performance.data} />}
					</CardState>
				</section>

				<section className="dash-card dash-funnel-card" aria-labelledby="dash-funnel-title">
					<header className="dash-card-head">
						<h2 id="dash-funnel-title"><Filter size={18} aria-hidden="true" />Lead Funnel</h2>
						<Link to="/kanban" className="dash-chip-link">View details<ArrowRight size={13} aria-hidden="true" /></Link>
					</header>
					<CardState loading={insights.loading} error={insights.error} onRetry={retryInsights}>
						{insights.data && <Funnel total={totalCount} qualified={qualifiedCount} converted={insights.data.converted} />}
					</CardState>
				</section>

				<section className="dash-card dash-insights" id="dash-insights" aria-labelledby="dash-insights-title">
					<header className="dash-card-head">
						<h2 id="dash-insights-title"><Sparkles size={18} aria-hidden="true" />AI Insights</h2>
						<span className="dash-badge">From lead scores</span>
					</header>
					<CardState loading={insights.loading || kpis.loading} error={insights.error} onRetry={retryInsights}>
						{insights.data && (
							<div className="dash-insight-body">
								<div className="dash-insight-hero">
									<span className="dash-insight-number">
										{conversion?.change != null ? `${conversion.change >= 0 ? "+" : "−"}${formatChange(conversion.change, " pts")}` : formatPercent(conversion?.value ?? 0)}
										{conversion?.change != null && (conversion.change >= 0 ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowDownRight size={16} aria-hidden="true" />)}
									</span>
									<p>
										{conversion?.change != null
											? `${conversion.change >= 0 ? "Increase" : "Change"} in conversion rate over the last 30 days`
											: "Overall conversion rate"}
									</p>
								</div>
								<ul className="dash-insight-list">
									<li>
										<Target size={15} aria-hidden="true" />
										<span>
											Top converting industry:{" "}
											{insights.data.topIndustry
												? <strong>{insights.data.topIndustry.industry} ({formatPercent(insights.data.topIndustry.rate)}, {insights.data.topIndustry.converted} of {formatCount(insights.data.topIndustry.total)})</strong>
												: <strong>not enough converted leads yet</strong>}
										</span>
									</li>
									<li>
										<Flame size={15} aria-hidden="true" />
										<span><strong>{formatCount(insights.data.hotLeads)}</strong> hot leads (score {HOT_SCORE}+)</span>
									</li>
									<li>
										<BrainCircuit size={15} aria-hidden="true" />
										<span>Average AI score <strong>{insights.data.averageScore !== null ? Math.round(insights.data.averageScore) : "—"}</strong></span>
									</li>
								</ul>
								{/* <button
									type="button"
									className="dash-button is-primary is-small"
									onClick={() => setFilters((current) => ({ ...current, minScore: HOT_SCORE, status: "", period: "all" }))}
								>
									Show hot leads<ArrowRight size={14} aria-hidden="true" />
								</button> */}
							</div>
						)}
					</CardState>
				</section>
			</div>

			<section className="dash-card dash-navigator" aria-labelledby="dash-navigator-title">
				<header className="dash-navigator-head">
					<h2 id="dash-navigator-title"><Target size={18} aria-hidden="true" />Lead Navigator</h2>
					<div className="dash-navigator-tools">
						<SelectMenu
							label="Status"
							icon={ListFilter}
							value={filters.status}
							options={statusOptions}
							onChange={(status) => setFilters({ ...filters, status })}
						/>
						<SelectMenu
							label="Lead score"
							icon={Gauge}
							value={filters.minScore}
							options={scoreOptions}
							onChange={(minScore) => setFilters({ ...filters, minScore })}
						/>
						<SelectMenu
							label="Created"
							icon={CalendarDays}
							value={filters.period}
							options={periodOptions}
							onChange={(period) => setFilters({ ...filters, period })}
						/>
						<label className="dash-search">
							<Search size={15} aria-hidden="true" />
							<input type="search" placeholder="Search leads…" aria-label="Search leads by name, company or email" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
						</label>
						{access.canCreate && (
							<button type="button" className="dash-button is-primary" onClick={() => setFormId("")}>
								<Plus size={15} aria-hidden="true" />Add Lead
							</button>
						)}
					</div>
				</header>

				<CardState loading={navigator.loading && !navigator.data} error={navigator.error} onRetry={retryNavigator}>
					{navigator.data && (
						<>
							<div className={`dash-table-wrap${navigator.loading ? " is-refreshing" : ""}`}>
								<table className="dash-table">
									<thead>
										<tr>
											<th scope="col">Lead name</th>
											<th scope="col">Company</th>
											<th scope="col">Email</th>
											<th scope="col">Lead score</th>
											<th scope="col">Status</th>
											<th scope="col">Source</th>
											<th scope="col"><span className="dash-sr-only">Actions</span></th>
										</tr>
									</thead>
									<tbody>
										{navigator.data.leads.map((lead: NavigatorLead, index) => (
											<tr key={lead.id} style={{ animationDelay: `${index * 35}ms` }}>
												<td>
													<span className="dash-lead">
														<span className="dash-avatar" aria-hidden="true">{initials(lead.name)}</span>
														{lead.name || "—"}
													</span>
												</td>
												<td>{lead.company || "—"}</td>
												<td className="dash-muted">{lead.email || "—"}</td>
												<td><span className={`dash-score ${scoreTone(lead.score)}`}>{lead.score === null ? "—" : Math.round(lead.score)}</span></td>
												<td><span className={`dash-status ${statusTone(lead.status)}`}>{lead.status || "—"}</span></td>
												<td className="dash-muted">{lead.source || "—"}</td>
												<td>
													<span className="dash-row-actions">
														<a href={recordUrl(lead.id)} target="_blank" rel="noopener noreferrer" className="dash-icon-button" title="Open in Salesforce" aria-label={`Open ${lead.name} in Salesforce`}>
															<ExternalLink size={15} aria-hidden="true" />
														</a>
														{access.canEdit && (
															<button type="button" className="dash-icon-button" title="Edit lead" aria-label={`Edit ${lead.name}`} onClick={() => setFormId(lead.id)}>
																<Pencil size={15} aria-hidden="true" />
															</button>
														)}
													</span>
												</td>
											</tr>
										))}
									</tbody>
								</table>
								{navigator.data.leads.length === 0 && <p className="dash-empty">No leads match these filters.</p>}
							</div>
							<footer className="dash-navigator-foot">
								<span>
									Top {Math.min(NAVIGATOR_PAGE_SIZE, navigator.data.leads.length)} of {formatCount(navigator.data.total)} leads by score
								</span>
								<button type="button" className="dash-link-button" onClick={() => navigate("/leads")}>
									View all leads<ArrowRight size={13} aria-hidden="true" />
								</button>
							</footer>
						</>
					)}
				</CardState>
			</section>

			{notice && (
				<div className={`dash-toast is-${notice.variant}`} role={notice.variant === "error" ? "alert" : "status"}>
					{notice.message}
				</div>
			)}

			{formId !== null && (
				<LeadRecordForm
					recordId={formId || undefined}
					onClose={() => setFormId(null)}
					onSaved={() => setRefreshKey((current) => current + 1)}
					notify={(message: string, variant: Notice["variant"] = "error") => setNotice({ message, variant })}
				/>
			)}
		</main>
	);
}
