/**
 * React port of the LWC leadKanbanBoard (force-app/main/default/lwc/leadKanbanBoard).
 * Each column loads from Salesforce on its own through GraphQL: the board opens with every
 * status's total and first cards, and more cards load per column on scroll. Search and date
 * filters run in Salesforce; status changes are saved with the UI API.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type UIEvent,
} from 'react';
import { CalendarDays, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { executeGraphQL } from '../../api/graphqlClient';
import { uiApiRequest } from '../../api/salesforce';
import { Spinner } from '../ui/spinner';
import { Toaster, toast } from '../ui/sonner';
import Loader from '../Loader';
import './LeadKanbanBoard.css';

// Cards fetched per column per request (first view and each "load more" on scroll).
const COLUMN_PAGE_SIZE = 20;
// Lets GraphQL page past its default 4,000-record limit inside a column.
const UPPER_BOUND = 1000000;
// Wait this long after typing before searching Salesforce.
const SEARCH_DELAY_MS = 350;
type PicklistResponse = { values?: { label: string; value: string }[] };
type ObjectInfoResponse = { defaultRecordTypeId?: string };

/** Lead Status values in the org's picklist order (default record type). */
async function loadLeadStatuses(): Promise<string[]> {
  const info = await uiApiRequest<ObjectInfoResponse>('ui-api/object-info/Lead', 'GET');
  if (!info.defaultRecordTypeId) return [];
  const picklist = await uiApiRequest<PicklistResponse>(
    `ui-api/object-info/Lead/picklist-values/${encodeURIComponent(info.defaultRecordTypeId)}/Status`,
    'GET'
  );
  return (picklist.values ?? []).map(({ value }) => value).filter(Boolean);
}

const DATE_OPTIONS = [
  { label: 'All Time', value: '' },
  { label: 'This Week', value: 'THIS_WEEK' },
  { label: 'Last Week', value: 'LAST_WEEK' },
  { label: 'This Month', value: 'THIS_MONTH' },
  { label: 'Last Month', value: 'LAST_MONTH' },
  { label: 'This Year', value: 'THIS_YEAR' },
  { label: 'Last Year', value: 'LAST_YEAR' },
  { label: 'Custom Range', value: 'CUSTOM' },
];

const LEAD_CARD_FIELDS = `
  Id
  Name { value }
  Company { value }
  Email { value }
  Phone { value }
  Status { value }
  CreatedDate { value }
  LeadScore__c @optional { value }`;

type GraphField<T> = { value?: T | null } | null | undefined;
type KanbanLeadRecord = {
  Id: string;
  Name: GraphField<string>;
  Company: GraphField<string>;
  Email: GraphField<string>;
  Phone: GraphField<string>;
  Status: GraphField<string>;
  CreatedDate: GraphField<string>;
  LeadScore__c?: GraphField<number>;
};
type LeadConnection = {
  totalCount?: number;
  edges: { node: KanbanLeadRecord }[];
  pageInfo: { endCursor: string | null; hasNextPage: boolean };
};
type ColumnsResponse = { uiapi?: { query?: Record<string, LeadConnection | undefined> } };
type StatusCountsResponse = {
  uiapi?: {
    aggregate?: {
      Lead?: {
        edges: { node: { aggregate?: { Status?: GraphField<string>; Id?: { count?: GraphField<number> } } } }[];
      };
    };
  };
};
type KanbanLead = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: string;
  createdDate: string;
  leadScore: number | null;
};
type DateRange = { filter: string; from: string; to: string };
type ColumnState = {
  leads: KanbanLead[];
  total: number;
  cursor: string | null;
  hasMore: boolean;
  loading: boolean;
};

const NO_DATE_RANGE: DateRange = { filter: '', from: '', to: '' };

function toKanbanLead(node: KanbanLeadRecord): KanbanLead {
  return {
    id: node.Id,
    name: node.Name?.value ?? '',
    company: node.Company?.value ?? '',
    email: node.Email?.value ?? '',
    phone: node.Phone?.value ?? '',
    status: node.Status?.value ?? '',
    createdDate: node.CreatedDate?.value ?? '',
    leadScore: node.LeadScore__c?.value ?? null,
  };
}

/** A GraphQL string literal (JSON escaping is valid GraphQL). */
function gqlString(value: string): string {
  return JSON.stringify(value);
}

/** Start/end (exclusive) of a date filter in the user's time zone, like the SOQL date literals. */
function dateBounds(range: DateRange): { from?: Date; to?: Date } {
  if (!range.filter) return {};
  if (range.filter === 'CUSTOM') {
    if (!range.from || !range.to) return {};
    const [fy, fm, fd] = range.from.split('-').map(Number);
    const [ty, tm, td] = range.to.split('-').map(Number);
    return { from: new Date(fy, fm - 1, fd), to: new Date(ty, tm - 1, td + 1) };
  }
  const now = new Date();
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const lastWeekStart = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() - 7);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const lastYearStart = new Date(now.getFullYear() - 1, 0, 1);
  switch (range.filter) {
    case 'THIS_WEEK': return { from: weekStart };
    case 'LAST_WEEK': return { from: lastWeekStart, to: weekStart };
    case 'THIS_MONTH': return { from: monthStart };
    case 'LAST_MONTH': return { from: lastMonthStart, to: monthStart };
    case 'THIS_YEAR': return { from: yearStart };
    case 'LAST_YEAR': return { from: lastYearStart, to: yearStart };
    default: return {};
  }
}

/**
 * GraphQL filter conditions shared by every column: not converted (converted leads cannot be
 * edited, as on the Leads table), name/company search, and the created-date range.
 */
function boardConditions(term: string, range: DateRange): string[] {
  const conditions = ['{ IsConverted: { eq: false } }'];
  const search = term.trim().replace(/[%_]/g, '');
  if (search) {
    const like = gqlString(`%${search}%`);
    conditions.push(`{ or: [{ Name: { like: ${like} } }, { Company: { like: ${like} } }] }`);
  }
  const { from, to } = dateBounds(range);
  if (from) conditions.push(`{ CreatedDate: { gte: { value: ${gqlString(from.toISOString())} } } }`);
  if (to) conditions.push(`{ CreatedDate: { lt: { value: ${gqlString(to.toISOString())} } } }`);
  return conditions;
}

/** Number of matching leads per Lead Status, in one aggregate query. */
async function fetchStatusCounts(conditions: string[]): Promise<Map<string, number>> {
  const data = await executeGraphQL<StatusCountsResponse, undefined>(`
    query LeadKanbanCounts {
      uiapi {
        aggregate {
          Lead(where: { and: [${conditions.join(', ')}] }, groupBy: { Status: { group: true } }) {
            edges { node { aggregate { Status { value } Id { count { value } } } } }
          }
        }
      }
    }`, undefined, { cacheControl: 'no-cache' });
  const counts = new Map<string, number>();
  (data.uiapi?.aggregate?.Lead?.edges ?? []).forEach(({ node }) => {
    const status = node.aggregate?.Status?.value ?? '';
    const count = node.aggregate?.Id?.count?.value ?? 0;
    if (status && count > 0) counts.set(status, count);
  });
  return counts;
}

/** One page of cards for several columns at once (aliased queries), newest first. */
async function fetchColumnPages(
  requests: { status: string; after: string | null }[],
  conditions: string[]
): Promise<Map<string, LeadConnection>> {
  if (!requests.length) return new Map();
  const parts = requests.map(({ status, after }, index) => `
        c${index}: Lead(
          first: ${COLUMN_PAGE_SIZE},
          ${after ? `after: ${gqlString(after)},` : ''}
          upperBound: ${UPPER_BOUND},
          where: { and: [{ Status: { eq: ${gqlString(status)} } }, ${conditions.join(', ')}] },
          orderBy: { CreatedDate: { order: DESC } }
        ) {
          totalCount
          edges { node { ${LEAD_CARD_FIELDS} } }
          pageInfo { endCursor hasNextPage }
        }`).join('\n');
  const data = await executeGraphQL<ColumnsResponse, undefined>(
    `query LeadKanbanColumns { uiapi { query { ${parts} } } }`,
    undefined,
    { cacheControl: 'no-cache' }
  );
  const result = new Map<string, LeadConnection>();
  requests.forEach(({ status }, index) => {
    const connection = data.uiapi?.query?.[`c${index}`];
    if (connection) result.set(status, connection);
  });
  return result;
}

// Known statuses keep their colours; any other Salesforce status gets one from a small palette.
const STATUS_TONES = ['tone-1', 'tone-2', 'tone-3', 'tone-4'];
function getColorClass(status: string, index: number): string {
  switch (status.toLowerCase()) {
    case 'new': return 'new';
    case 'open': return 'new';
    case 'contacted': return 'contacted';
    case 'engaged': return 'engaged';
    case 'unqualified': return 'unqualified';
    case 'qualified': return 'qualified';
    default: return STATUS_TONES[index % STATUS_TONES.length];
  }
}

export default function LeadKanbanBoard() {
  // Per-status cards, totals and paging cursors loaded from Salesforce.
  const [board, setBoard] = useState<Record<string, ColumnState>>({});
  // Lead Status picklist from Salesforce; decides the columns and their order.
  const [picklistStatuses, setPicklistStatuses] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    loadLeadStatuses()
      .then(values => { if (active) setPicklistStatuses(values); })
      .catch(error => {
        // Without the picklist the board still shows every status its leads use.
        console.error('Unable to load Lead Status values:', error);
      });
    return () => { active = false; };
  }, []);
  const [searchKey, setSearchKey] = useState('');
  const [selectedDateFilter, setSelectedDateFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [isCustomDate, setIsCustomDate] = useState(false);
  // The range the board is filtered by; picking "Custom Range" keeps the previous
  // range applied until both dates are chosen, like the LWC.
  const [appliedRange, setAppliedRange] = useState<DateRange>(NO_DATE_RANGE);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<string | null>(null);
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());
  // The search text Salesforce is filtered by (follows the input after a short pause).
  const [appliedSearch, setAppliedSearch] = useState('');
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ignores responses from loads that a newer search, filter or refresh has replaced.
  const loadVersion = useRef(0);
  const conditions = useMemo(() => boardConditions(appliedSearch, appliedRange), [appliedSearch, appliedRange]);

  const loadLeads = useCallback(async () => {
    const version = ++loadVersion.current;
    setIsInitialLoading(true);
    try {
      const counts = await fetchStatusCounts(conditions);
      const pages = await fetchColumnPages(
        [...counts.keys()].map(status => ({ status, after: null })),
        conditions
      );
      if (version !== loadVersion.current) return;
      const next: Record<string, ColumnState> = {};
      counts.forEach((count, status) => {
        const page = pages.get(status);
        next[status] = {
          leads: (page?.edges ?? []).map(({ node }) => toKanbanLead(node)),
          total: page?.totalCount ?? count,
          cursor: page?.pageInfo.endCursor ?? null,
          hasMore: page?.pageInfo.hasNextPage ?? false,
          loading: false,
        };
      });
      setBoard(next);
    } catch (error) {
      if (version !== loadVersion.current) return;
      console.error('Error loading leads:', error);
      toast.error(error instanceof Error ? error.message : 'Unable to load leads.');
    } finally {
      if (version === loadVersion.current) setIsInitialLoading(false);
    }
  }, [conditions]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  /* -------------------- COLUMNS -------------------- */

  const columns = useMemo(() => {
    // Picklist order first, then any status leads have that the picklist no longer lists, so no
    // lead is ever left off the board.
    const extraStatuses = Object.keys(board).filter(status => !picklistStatuses.includes(status));
    const statuses = [...picklistStatuses, ...extraStatuses];
    return statuses.flatMap((status, index) => {
      const column = board[status];
      const total = column?.total ?? 0;
      // Empty statuses stay hidden, except picklist values while dragging so they can take a drop
      if (total === 0 && !(draggingId && picklistStatuses.includes(status))) return [];
      return [{
        status,
        total,
        visibleLeads: column?.leads ?? [],
        hasMore: column?.hasMore ?? false,
        loading: column?.loading ?? false,
        colorClass: `${getColorClass(status, index)} fade-in`,
      }];
    });
  }, [board, picklistStatuses, draggingId]);

  // Leads matching the search and date filters across all columns (for the toolbar count).
  const visibleLeadCount = columns.reduce((total, col) => total + col.total, 0);

  // Text on the date chip, e.g. "All time", "This Month", "2024-04-01 → 2024-04-30".
  const dateChipLabel = useMemo(() => {
    if (appliedRange.filter === 'CUSTOM') {
      return appliedRange.from && appliedRange.to ? `${appliedRange.from} → ${appliedRange.to}` : 'Custom range';
    }
    return DATE_OPTIONS.find(opt => opt.value === appliedRange.filter && opt.value)?.label ?? 'All time';
  }, [appliedRange]);

  const hasActiveFilters = !!(selectedDateFilter || fromDate || toDate);

  /* -------------------- HOVER OPEN / CLOSE -------------------- */

  function cancelClose() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function handleTriggerMouseEnter() {
    cancelClose();
    setIsFilterPanelOpen(true);
  }

  function handleWrapperMouseLeave(event: { currentTarget: HTMLElement }) {
    // Keep the card open while a date field inside it is in use (its picker sits outside the card).
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && event.currentTarget.contains(active)) return;
    // Delay close so moving between button ↔ popup doesn't snap shut
    closeTimer.current = setTimeout(() => {
      setIsFilterPanelOpen(false);
      closeTimer.current = null;
    }, 150);
  }

  /* -------------------- FILTER HANDLING -------------------- */

  function applyRange(range: DateRange) {
    setAppliedRange(range);
  }

  function handleApplyFilters() {
    if (isCustomDate && (!fromDate || !toDate)) {
      toast.warning('Missing Dates', {
        description: 'Please select both From and To dates for a custom range.',
      });
      return;
    }
    // Enter searches straight away instead of waiting for the pause.
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (searchKey.trim() !== appliedSearch) setAppliedSearch(searchKey.trim());
    else void loadLeads();
  }

  function handleSearchInput(value: string) {
    setSearchKey(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setAppliedSearch(value.trim());
      searchTimer.current = null;
    }, SEARCH_DELAY_MS);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') handleApplyFilters();
  }

  function handleDatePillClick(value: string) {
    setSelectedDateFilter(value);
    if (value !== 'CUSTOM') {
      setFromDate('');
      setToDate('');
      setIsCustomDate(false);
      applyRange({ filter: value, from: '', to: '' });
    } else {
      setIsCustomDate(true);
    }
  }

  function handleCustomDateChange(nextFrom: string, nextTo: string) {
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (nextFrom && nextTo) {
      applyRange({ filter: 'CUSTOM', from: nextFrom, to: nextTo });
      setIsCustomDate(false);
    }
  }

  // Clears only the date filter (the chip's ✕ and trash); the search text stays.
  function clearDateFilter() {
    setSelectedDateFilter('');
    setFromDate('');
    setToDate('');
    setIsCustomDate(false);
    applyRange(NO_DATE_RANGE);
  }

  function clearAllFilters() {
    setSearchKey('');
    setAppliedSearch('');
    setSelectedDateFilter('');
    setFromDate('');
    setToDate('');
    setIsCustomDate(false);
    applyRange(NO_DATE_RANGE);
  }

  /* -------------------- DRAG & DROP -------------------- */

  // Moves a card to another column, keeping both columns' totals right.
  function moveLead(lead: KanbanLead, fromStatus: string, toStatus: string) {
    setBoard(current => {
      const source = current[fromStatus];
      const target = current[toStatus] ?? { leads: [], total: 0, cursor: null, hasMore: false, loading: false };
      const moved = { ...lead, status: toStatus };
      return {
        ...current,
        ...(source ? {
          [fromStatus]: {
            ...source,
            leads: source.leads.filter(item => item.id !== lead.id),
            total: Math.max(0, source.total - 1),
          },
        } : {}),
        [toStatus]: {
          ...target,
          leads: [moved, ...target.leads.filter(item => item.id !== lead.id)],
          total: target.total + 1,
        },
      };
    });
  }

  function findLead(leadId: string): KanbanLead | undefined {
    for (const column of Object.values(board)) {
      const lead = column.leads.find(item => item.id === leadId);
      if (lead) return lead;
    }
    return undefined;
  }

  function handleDragStart(event: DragEvent<HTMLDivElement>, leadId: string) {
    event.dataTransfer.setData('text/plain', leadId);
    event.dataTransfer.effectAllowed = 'move';
    setDraggingId(leadId);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDragOverStatus(null);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, status: string) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverStatus !== status) setDragOverStatus(status);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>, status: string) {
    // Ignore leave events fired when moving between children of the column
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragOverStatus(current => (current === status ? null : current));
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>, newStatus: string) {
    event.preventDefault();
    setDragOverStatus(null);
    setDraggingId(null);
    const leadId = event.dataTransfer.getData('text/plain');
    const lead = findLead(leadId);
    if (!lead || savingIds.has(leadId)) return;

    const oldStatus = lead.status;
    // Don't update if dropped in the same column
    if (oldStatus === newStatus) return;

    // Move the card right away; put it back if Salesforce rejects the change
    moveLead(lead, oldStatus, newStatus);
    setSavingIds(current => new Set(current).add(leadId));
    try {
      await uiApiRequest(`ui-api/records/${encodeURIComponent(leadId)}`, 'PATCH', {
        fields: { Status: newStatus },
      });
      toast.success('Success', { description: `Lead moved from ${oldStatus} to ${newStatus}` });
    } catch (error) {
      console.error('Error updating lead status:', error);
      moveLead({ ...lead, status: newStatus }, newStatus, oldStatus);
      toast.error('Error', {
        description: error instanceof Error ? error.message : 'Unable to update lead status.',
      });
    } finally {
      setSavingIds(current => {
        const next = new Set(current);
        next.delete(leadId);
        return next;
      });
    }
  }

  /* -------------------- LAZY LOADING -------------------- */

  // Each column scrolls on its own; nearing its end loads that column's next page.
  function handleColumnScroll(event: UIEvent<HTMLDivElement>) {
    const list = event.currentTarget;
    const status = list.dataset.status;
    if (status && list.scrollTop + list.clientHeight >= list.scrollHeight - 120) {
      void loadMoreForColumn(status);
    }
  }

  async function loadMoreForColumn(status: string) {
    const column = board[status];
    if (!column || !column.hasMore || column.loading || !column.cursor) return;
    const version = loadVersion.current;
    setBoard(current => ({ ...current, [status]: { ...current[status], loading: true } }));
    try {
      const page = (await fetchColumnPages([{ status, after: column.cursor }], conditions)).get(status);
      if (version !== loadVersion.current) return;
      setBoard(current => {
        const existing = current[status];
        if (!existing) return current;
        const seen = new Set(existing.leads.map(item => item.id));
        const added = (page?.edges ?? []).map(({ node }) => toKanbanLead(node)).filter(item => !seen.has(item.id));
        return {
          ...current,
          [status]: {
            ...existing,
            leads: [...existing.leads, ...added],
            cursor: page?.pageInfo.endCursor ?? null,
            hasMore: page?.pageInfo.hasNextPage ?? false,
            loading: false,
          },
        };
      });
    } catch (error) {
      console.error('Error loading more leads:', error);
      if (version === loadVersion.current) {
        setBoard(current => ({ ...current, [status]: { ...current[status], loading: false } }));
      }
    }
  }

  return (
    <div className="lead-kanban">
      <Toaster />

      {/* Kanban Header: search and filter chips on the left (same controls as the Leads page,
          styles/controls.css), board actions on the right. */}
      <div className="kanbanHeader">
        <div className="kanban-toolbar-left">
          <label className="lead-search-field">
            <Search size={15} aria-hidden="true" />
            <input
              className="lead-search"
              type="search"
              aria-label="Search leads"
              placeholder="Search by name or company..."
              value={searchKey}
              onChange={event => handleSearchInput(event.target.value)}
              onKeyDown={handleKeyDown}
            />
          </label>

          <div className="lead-filter-bar" role="group" aria-label="Kanban filters">
            {/* Hover wrapper keeps the card open while the cursor is anywhere inside */}
            <div
              className="lead-filter-chip-wrap"
              onMouseEnter={handleTriggerMouseEnter}
              onMouseLeave={handleWrapperMouseLeave}
            >
              <div className={`lead-filter-chip${hasActiveFilters ? ' is-applied' : ''}${isFilterPanelOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="lead-filter-chip-main"
                  aria-expanded={isFilterPanelOpen}
                  aria-haspopup="dialog"
                  title="Created date"
                  onClick={() => setIsFilterPanelOpen(open => !open)}
                >
                  <CalendarDays size={14} aria-hidden="true" />
                  <span>{dateChipLabel}</span>
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="lead-filter-chip-clear"
                    aria-label="Clear Created date filter"
                    title="Clear filter"
                    onClick={clearDateFilter}
                  >
                    <X size={12} strokeWidth={2.5} aria-hidden="true" />
                  </button>
                )}
              </div>

              {isFilterPanelOpen && (
                <div className="lead-filter-editor" role="dialog" aria-label="Created date filter">
                  <div className="lead-filter-editor-header">
                    <h3>Created date</h3>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        className="lead-filter-remove"
                        aria-label="Clear Created date filter"
                        title="Clear filter"
                        onClick={clearDateFilter}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="lead-filter-editor-body">
                    <div className="lead-filter-options">
                      {DATE_OPTIONS.map(opt => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`lead-filter-option${selectedDateFilter === opt.value ? ' is-selected' : ''}`}
                          aria-pressed={selectedDateFilter === opt.value}
                          onClick={() => handleDatePillClick(opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {isCustomDate && (
                      <div className="lead-filter-date-range">
                        <label>
                          From
                          <input
                            type="date"
                            value={fromDate}
                            onChange={event => handleCustomDateChange(event.target.value, toDate)}
                          />
                        </label>
                        <label>
                          To
                          <input
                            type="date"
                            value={toDate}
                            onChange={event => handleCustomDateChange(fromDate, event.target.value)}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="kanban-toolbar-right">
          <span className="lead-count" aria-live="polite">
            {isInitialLoading ? 'Loading…' : `${visibleLeadCount.toLocaleString()} ${visibleLeadCount === 1 ? 'lead' : 'leads'}`}
          </span>
          <button type="button" className="workspace-button kanban-refresh" disabled={isInitialLoading} onClick={() => void loadLeads()}>
            <RefreshCw size={14} className={isInitialLoading ? 'workspace-spin' : undefined} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* kanban view */}
      <div className="page-wrapper">
        <div className="kanban-card-container">
          <div className="kanban-board">
            {isInitialLoading ? (
              <div className="spinner-container">
                <Loader size="lg" label="Loading the board…" />
              </div>
            ) : columns.length > 0 ? (
              columns.map(col => (
                <div
                  key={col.status}
                  className={`${col.colorClass}${dragOverStatus === col.status ? ' drag-over' : ''}`}
                  onDragOver={event => handleDragOver(event, col.status)}
                  onDragLeave={event => handleDragLeave(event, col.status)}
                  onDrop={event => void handleDrop(event, col.status)}
                >
                  <h2 className="column-header">{col.status} ({col.total.toLocaleString()})</h2>

                  <div className="kanban-column-body" data-status={col.status} onScroll={handleColumnScroll}>
                  {draggingId && dragOverStatus === col.status
                    && !col.visibleLeads.some(lead => lead.id === draggingId) && (
                    <div className="drop-placeholder">Drop to move to {col.status}</div>
                  )}

                  {col.visibleLeads.map(lead => (
                    <div
                      key={lead.id}
                      className={`kanban-card${draggingId === lead.id ? ' dragging' : ''}${savingIds.has(lead.id) ? ' saving' : ''}`}
                      draggable={!savingIds.has(lead.id)}
                      aria-busy={savingIds.has(lead.id)}
                      onDragStart={event => handleDragStart(event, lead.id)}
                      onDragEnd={handleDragEnd}
                    >
                      {savingIds.has(lead.id) && (
                        <Spinner className="saving-spinner size-4" aria-label="Saving" />
                      )}
                      <div className="card-header">
                        <a
                          className="lead-name link"
                          href={`/lightning/r/Lead/${encodeURIComponent(lead.id)}/view`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {lead.name}
                        </a>
                        <p className="lead-company"><strong>Company:</strong> {lead.company}</p>
                      </div>

                      <div className="card-details">
                        <p><strong>Email:</strong> {lead.email}</p>
                        <p><strong>Phone:</strong> {lead.phone}</p>
                        <p><strong>Lead Score:</strong> {lead.leadScore ?? ''}</p>
                        <p><strong>Status:</strong> {lead.status}</p>
                      </div>
                    </div>
                  ))}
                  {col.loading && (
                    <div className="scroll-spinner">
                      <Spinner className="size-5" />
                    </div>
                  )}
                  </div>
                </div>
              ))
            ) : (
              <div className="no-data">
                <Search size={32} aria-hidden="true" />
                <h3>No Data Available</h3>
                <p>No leads found. Try modifying your search or date range.</p>
                <button type="button" className="clear-all-btn" onClick={clearAllFilters}>
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
