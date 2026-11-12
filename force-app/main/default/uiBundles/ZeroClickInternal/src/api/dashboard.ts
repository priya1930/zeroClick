/**
 * Dashboard numbers, all read live from Salesforce through the GraphQL UI API aggregate queries.
 *
 * The UI API runs at most 10 "data fetchers" (aliased sub-queries) per request and cannot group
 * by date functions in this org, so time series are built from counted date ranges, sent in
 * batches of 10 in parallel.
 */
import { executeGraphQL } from "./graphqlClient";

const MAX_FETCHERS_PER_QUERY = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Lead score at or above this counts as a hot lead. */
export const HOT_SCORE = 70;

type CountSpec = { key: string; where?: string };

type AggregateCountResponse = {
	uiapi?: {
		aggregate?: Record<string, { edges?: { node?: { aggregate?: { Id?: { count?: { value?: number | null } } } } }[] }>;
	};
};

function gql(value: string): string {
	return JSON.stringify(value);
}

function createdBetween(from: Date, to: Date): string {
	return `{ and: [{ CreatedDate: { gte: { value: ${gql(from.toISOString())} } } }, { CreatedDate: { lt: { value: ${gql(to.toISOString())} } } }] }`;
}

function and(...conditions: (string | undefined)[]): string | undefined {
	const parts = conditions.filter(Boolean) as string[];
	if (parts.length === 0) return undefined;
	return parts.length === 1 ? parts[0] : `{ and: [${parts.join(", ")}] }`;
}

const QUALIFIED = `{ Status: { eq: "Qualified" } }`;
const CONVERTED = `{ IsConverted: { eq: true } }`;
const SCORED = `{ LeadScore__c: { gt: 0 } }`;
const HOT = `{ LeadScore__c: { gte: ${HOT_SCORE} } }`;

/** Counts many Lead filters at once: 10 per request, requests in parallel. */
async function countLeads(specs: CountSpec[]): Promise<Record<string, number>> {
	const batches: CountSpec[][] = [];
	for (let index = 0; index < specs.length; index += MAX_FETCHERS_PER_QUERY) {
		batches.push(specs.slice(index, index + MAX_FETCHERS_PER_QUERY));
	}
	const results = await Promise.all(batches.map(async (batch) => {
		const parts = batch.map(({ where }, index) =>
			`c${index}: Lead${where ? `(where: ${where})` : ""} { edges { node { aggregate { Id { count { value } } } } } }`
		);
		const data = await executeGraphQL<AggregateCountResponse, undefined>(
			`query DashboardCounts { uiapi { aggregate { ${parts.join("\n")} } } }`,
			undefined,
			{ cacheControl: "no-cache" }
		);
		const aggregate = data.uiapi?.aggregate ?? {};
		return batch.map(({ key }, index) =>
			[key, aggregate[`c${index}`]?.edges?.[0]?.node?.aggregate?.Id?.count?.value ?? 0] as const
		);
	}));
	return Object.fromEntries(results.flat());
}

function startOfDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/* -------------------- KPI cards -------------------- */

export type KpiKey = "total" | "qualified" | "conversion" | "scored";

export type Kpi = {
	key: KpiKey;
	/** Count, or a percentage (0–100) for the conversion rate. */
	value: number;
	/** Last 30 days against the 30 days before: percent change (points for the conversion rate). */
	change: number | null;
	/** Weekly values for the last 8 weeks, oldest first. */
	trend: number[];
};

const TREND_WEEKS = 8;

function rate(part: number, whole: number): number {
	return whole > 0 ? (part / whole) * 100 : 0;
}

function percentChange(current: number, previous: number): number | null {
	if (previous === 0) return current === 0 ? 0 : null;
	return ((current - previous) / previous) * 100;
}

export async function loadKpis(now = new Date()): Promise<Kpi[]> {
	const tomorrow = new Date(+startOfDay(now) + DAY_MS);
	const last30 = createdBetween(new Date(+tomorrow - 30 * DAY_MS), tomorrow);
	const prev30 = createdBetween(new Date(+tomorrow - 60 * DAY_MS), new Date(+tomorrow - 30 * DAY_MS));

	const specs: CountSpec[] = [
		{ key: "total" },
		{ key: "qualified", where: QUALIFIED },
		{ key: "converted", where: CONVERTED },
		{ key: "scored", where: SCORED },
		{ key: "total30", where: last30 },
		{ key: "totalPrev30", where: prev30 },
		{ key: "qualified30", where: and(QUALIFIED, last30) },
		{ key: "qualifiedPrev30", where: and(QUALIFIED, prev30) },
		{ key: "converted30", where: and(CONVERTED, last30) },
		{ key: "convertedPrev30", where: and(CONVERTED, prev30) },
		{ key: "scored30", where: and(SCORED, last30) },
		{ key: "scoredPrev30", where: and(SCORED, prev30) },
	];
	// Weekly buckets for the small trend lines (leads created in each week).
	for (let week = 0; week < TREND_WEEKS; week += 1) {
		const to = new Date(+tomorrow - (TREND_WEEKS - 1 - week) * 7 * DAY_MS);
		const range = createdBetween(new Date(+to - 7 * DAY_MS), to);
		specs.push(
			{ key: `w${week}`, where: range },
			{ key: `w${week}q`, where: and(QUALIFIED, range) },
			{ key: `w${week}c`, where: and(CONVERTED, range) },
			{ key: `w${week}s`, where: and(SCORED, range) },
		);
	}
	const c = await countLeads(specs);
	const weeks = Array.from({ length: TREND_WEEKS }, (_, week) => week);

	return [
		{ key: "total", value: c.total, change: percentChange(c.total30, c.totalPrev30), trend: weeks.map((w) => c[`w${w}`]) },
		{ key: "qualified", value: c.qualified, change: percentChange(c.qualified30, c.qualifiedPrev30), trend: weeks.map((w) => c[`w${w}q`]) },
		{
			key: "conversion",
			value: rate(c.converted, c.total),
			change: c.total30 || c.totalPrev30 ? rate(c.converted30, c.total30) - rate(c.convertedPrev30, c.totalPrev30) : null,
			trend: weeks.map((w) => rate(c[`w${w}c`], c[`w${w}`])),
		},
		{ key: "scored", value: c.scored, change: percentChange(c.scored30, c.scoredPrev30), trend: weeks.map((w) => c[`w${w}s`]) },
	];
}

/* -------------------- Lead performance (leads created over time) -------------------- */

export type PerformanceRange = "7D" | "30D" | "90D" | "1Y";

export type PerformancePoint = { label: string; detail: string; value: number };

export async function loadPerformance(range: PerformanceRange, now = new Date()): Promise<PerformancePoint[]> {
	const today = startOfDay(now);
	const buckets: { from: Date; to: Date; label: string; detail: string }[] = [];
	const short = (date: Date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric" });

	if (range === "1Y") {
		for (let month = 11; month >= 0; month -= 1) {
			const from = new Date(today.getFullYear(), today.getMonth() - month, 1);
			const to = new Date(today.getFullYear(), today.getMonth() - month + 1, 1);
			buckets.push({
				from,
				to,
				label: from.toLocaleDateString(undefined, { month: "short" }),
				detail: from.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
			});
		}
	} else if (range === "90D") {
		const end = new Date(+today + DAY_MS);
		for (let week = 12; week >= 0; week -= 1) {
			const to = new Date(+end - week * 7 * DAY_MS);
			const from = new Date(+to - 7 * DAY_MS);
			buckets.push({ from, to, label: short(from), detail: `Week of ${short(from)}` });
		}
	} else {
		const days = range === "7D" ? 7 : 30;
		for (let day = days - 1; day >= 0; day -= 1) {
			const from = new Date(+today - day * DAY_MS);
			buckets.push({
				from,
				to: new Date(+from + DAY_MS),
				label: short(from),
				detail: from.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }),
			});
		}
	}

	const counts = await countLeads(buckets.map(({ from, to }, index) => ({ key: `b${index}`, where: createdBetween(from, to) })));
	return buckets.map(({ label, detail }, index) => ({ label, detail, value: counts[`b${index}`] ?? 0 }));
}

/* -------------------- Funnel and AI insights -------------------- */

type GroupEdge = {
	node?: {
		aggregate?: Record<string, { value?: unknown; count?: { value?: number | null }; avg?: { value?: number | null } } | undefined>;
	};
};

type GroupResponse = {
	uiapi?: { aggregate?: Record<string, { edges?: GroupEdge[] } | undefined> };
};

export type StatusCount = { status: string; count: number };

export type TopIndustry = { industry: string; rate: number; converted: number; total: number };

export type Insights = {
	statuses: StatusCount[];
	converted: number;
	averageScore: number | null;
	hotLeads: number;
	/** Industry with the highest share of converted leads (at least one conversion). */
	topIndustry: TopIndustry | null;
};

export async function loadInsights(): Promise<Insights> {
	const data = await executeGraphQL<GroupResponse, undefined>(`
		query DashboardInsights {
			uiapi {
				aggregate {
					status: Lead(groupBy: { Status: { group: true } }) {
						edges { node { aggregate { Status { value } Id { count { value } } } } }
					}
					converted: Lead(where: ${CONVERTED}) {
						edges { node { aggregate { Id { count { value } } } } }
					}
					score: Lead(where: ${SCORED}) {
						edges { node { aggregate { LeadScore__c { avg { value } } } } }
					}
					hot: Lead(where: ${HOT}) {
						edges { node { aggregate { Id { count { value } } } } }
					}
					industry: Lead(where: { Industry: { ne: null } }, groupBy: { Industry: { group: true } }) {
						edges { node { aggregate { Industry { value } Id { count { value } } } } }
					}
					industryConverted: Lead(where: { and: [{ Industry: { ne: null } }, ${CONVERTED}] }, groupBy: { Industry: { group: true } }) {
						edges { node { aggregate { Industry { value } Id { count { value } } } } }
					}
				}
			}
		}`, undefined, { cacheControl: "no-cache" });

	const aggregate = data.uiapi?.aggregate ?? {};
	const first = (alias: string) => aggregate[alias]?.edges?.[0]?.node?.aggregate;
	const groups = (alias: string, field: string) => (aggregate[alias]?.edges ?? []).map(({ node }) => ({
		key: String(node?.aggregate?.[field]?.value ?? ""),
		count: node?.aggregate?.Id?.count?.value ?? 0,
	})).filter(({ key }) => key);

	const statuses = groups("status", "Status")
		.map(({ key, count }) => ({ status: key, count }))
		.sort((a, b) => b.count - a.count);

	const totals = new Map(groups("industry", "Industry").map(({ key, count }) => [key, count]));
	let topIndustry: TopIndustry | null = null;
	for (const { key, count } of groups("industryConverted", "Industry")) {
		const total = totals.get(key) ?? 0;
		if (!total) continue;
		const share = (count / total) * 100;
		if (!topIndustry || share > topIndustry.rate || (share === topIndustry.rate && count > topIndustry.converted)) {
			topIndustry = { industry: key, rate: share, converted: count, total };
		}
	}

	return {
		statuses,
		converted: first("converted")?.Id?.count?.value ?? 0,
		averageScore: first("score")?.LeadScore__c?.avg?.value ?? null,
		hotLeads: first("hot")?.Id?.count?.value ?? 0,
		topIndustry,
	};
}

/* -------------------- Lead navigator (top leads by score) -------------------- */

export type NavigatorLead = {
	id: string;
	name: string;
	company: string;
	email: string;
	score: number | null;
	status: string;
	source: string;
};

export type NavigatorPeriod = "all" | "month" | "30d" | "year";

export type NavigatorFilters = {
	status: string;
	minScore: number;
	period: NavigatorPeriod;
	search: string;
};

type NavigatorResponse = {
	uiapi?: {
		query?: {
			Lead?: {
				totalCount?: number;
				edges?: { node?: Record<string, unknown> }[];
			};
		};
	};
};

export const NAVIGATOR_PAGE_SIZE = 8;

export async function loadNavigatorLeads(filters: NavigatorFilters, now = new Date()): Promise<{ leads: NavigatorLead[]; total: number }> {
	const conditions: string[] = [`{ IsConverted: { eq: false } }`];
	if (filters.status) conditions.push(`{ Status: { eq: ${gql(filters.status)} } }`);
	if (filters.minScore > 0) conditions.push(`{ LeadScore__c: { gte: ${filters.minScore} } }`);
	if (filters.period !== "all") {
		const from = filters.period === "month"
			? new Date(now.getFullYear(), now.getMonth(), 1)
			: filters.period === "year"
				? new Date(now.getFullYear(), 0, 1)
				: new Date(+startOfDay(now) - 29 * DAY_MS);
		conditions.push(`{ CreatedDate: { gte: { value: ${gql(from.toISOString())} } } }`);
	}
	const term = filters.search.trim().replace(/[%_]/g, "");
	if (term) {
		const like = gql(`%${term}%`);
		conditions.push(`{ or: [{ Name: { like: ${like} } }, { Company: { like: ${like} } }, { Email: { like: ${like} } }] }`);
	}

	const data = await executeGraphQL<NavigatorResponse, undefined>(`
		query DashboardNavigator {
			uiapi {
				query {
					Lead(
						first: ${NAVIGATOR_PAGE_SIZE},
						upperBound: 1000000,
						where: { and: [${conditions.join(", ")}] },
						orderBy: { LeadScore__c: { order: DESC, nulls: LAST }, CreatedDate: { order: DESC } }
					) {
						totalCount
						edges {
							node {
								Id
								Name { value }
								Company { value }
								Email { value }
								LeadScore__c @optional { value }
								Status { value }
								LeadSource { value }
							}
						}
					}
				}
			}
		}`, undefined, { cacheControl: "no-cache" });

	const connection = data.uiapi?.query?.Lead;
	const text = (field: unknown) => {
		const value = field && typeof field === "object" ? (field as { value?: unknown }).value : field;
		return value === null || value === undefined ? "" : String(value);
	};
	const leads = (connection?.edges ?? []).map(({ node = {} }) => {
		const score = text(node.LeadScore__c);
		return {
			id: text(node.Id),
			name: text(node.Name),
			company: text(node.Company),
			email: text(node.Email),
			score: score === "" ? null : Number(score),
			status: text(node.Status),
			source: text(node.LeadSource),
		};
	});
	return { leads, total: connection?.totalCount ?? leads.length };
}
