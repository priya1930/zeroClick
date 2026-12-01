import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { leadActionRequest } from "./salesforce";
import { PROFILE_UPDATED_EVENT } from "./userDirectory";

export const STALE = {
	dashboard: 2 * 60_000,
	kanban: 60_000,
	leads: 2 * 60_000,
	reference: 30 * 60_000,
} as const;

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 60_000,
			gcTime: 30 * 60_000,
			refetchOnWindowFocus: false,
			retry: 1,
		},
	},
});

export function cachedFetch<T>(queryKey: QueryKey, queryFn: () => Promise<T>, staleTime: number = STALE.reference): Promise<T> {
	return queryClient.fetchQuery({ queryKey, queryFn, staleTime });
}

export function readCache<T>(queryKey: QueryKey, maxAge: number): { data: T | undefined; fresh: boolean } {
	const state = queryClient.getQueryState<T>(queryKey);
	const data = state?.data;
	const fresh = Boolean(state && data !== undefined && !state.isInvalidated && Date.now() - state.dataUpdatedAt < maxAge);
	return { data, fresh };
}

export function writeCache<T>(queryKey: QueryKey, data: T, options: { keepAge?: boolean } = {}): void {
	const before = queryClient.getQueryState(queryKey);
	queryClient.setQueryData(queryKey, data, options.keepAge && before?.dataUpdatedAt ? { updatedAt: before.dataUpdatedAt } : undefined);
	if (options.keepAge && before?.isInvalidated) {
		void queryClient.invalidateQueries({ queryKey, exact: true, refetchType: "none" });
	}
}

type LeadDataArea = "leads" | "kanban" | "dashboard";

export function invalidateLeadData(except?: LeadDataArea): void {
	for (const area of ["leads", "kanban", "dashboard"] as const) {
		if (area !== except) void queryClient.invalidateQueries({ queryKey: [area] });
	}
}

export type LeadAccess = { canCreate?: boolean; canEdit?: boolean; canDelete?: boolean; canConvert?: boolean; [key: string]: unknown };

export function loadLeadAccess(): Promise<LeadAccess> {
	return cachedFetch(["lead-access"], () => leadActionRequest<LeadAccess>("access", "GET"));
}

if (typeof window !== "undefined") {
	window.addEventListener(PROFILE_UPDATED_EVENT, () => {
		queryClient.removeQueries({ queryKey: ["me"] });
		queryClient.removeQueries({ queryKey: ["lead-filter-options"] });
	});
}
