/**
 * React port of the LWC leadKanbanBoard (force-app/main/default/lwc/leadKanbanBoard).
 * Leads load once through GraphQL; search and date filters run in the browser and
 * status changes are saved with the UI API.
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
import './LeadKanbanBoard.css';

const BATCH_SIZE = 10;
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

const KANBAN_LEADS_QUERY = `
  query LeadKanbanLeads($after: String) {
    uiapi {
      query {
        Lead(first: 200, after: $after, orderBy: { CreatedDate: { order: DESC } }) {
          edges {
            node {
              Id
              Name { value }
              Company { value }
              Email { value }
              Phone { value }
              Status { value }
              CreatedDate { value }
              IsConverted { value }
              LeadScore__c @optional { value }
            }
          }
          pageInfo { endCursor hasNextPage }
        }
      }
    }
  }`;

type GraphField<T> = { value?: T | null } | null | undefined;
type KanbanLeadRecord = {
  Id: string;
  IsConverted?: GraphField<boolean>;
  Name: GraphField<string>;
  Company: GraphField<string>;
  Email: GraphField<string>;
  Phone: GraphField<string>;
  Status: GraphField<string>;
  CreatedDate: GraphField<string>;
  LeadScore__c?: GraphField<number>;
};
type KanbanLeadsResponse = {
  uiapi?: {
    query?: {
      Lead?: {
        edges: { node: KanbanLeadRecord }[];
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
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

const NO_DATE_RANGE: DateRange = { filter: '', from: '', to: '' };

async function fetchKanbanLeads(): Promise<KanbanLead[]> {
  const leads: KanbanLead[] = [];
  let after: string | null = null;

  while (true) {
    const data: KanbanLeadsResponse = await executeGraphQL<
      KanbanLeadsResponse,
      { after: string | null }
    >(KANBAN_LEADS_QUERY, { after });
    const connection = data.uiapi?.query?.Lead;
    if (!connection) {
      throw new Error('Salesforce returned no Lead query data.');
    }

    // Converted leads cannot be edited, so they stay off the board (as on the Leads table).
    leads.push(
      ...connection.edges.filter(({ node }) => node.IsConverted?.value !== true).map(({ node }) => ({
        id: node.Id,
        name: node.Name?.value ?? '',
        company: node.Company?.value ?? '',
        email: node.Email?.value ?? '',
        phone: node.Phone?.value ?? '',
        status: node.Status?.value ?? '',
        createdDate: node.CreatedDate?.value ?? '',
        leadScore: node.LeadScore__c?.value ?? null,
      }))
    );
    if (!connection.pageInfo.hasNextPage) return leads;
    if (!connection.pageInfo.endCursor) {
      throw new Error('Salesforce pagination returned no Lead cursor.');
    }
    after = connection.pageInfo.endCursor;
  }
}

function toDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Client-side equivalent of the SOQL date literals used by LeadKanbanController. */
function matchesDateRange(createdDate: string, range: DateRange): boolean {
  if (!range.filter || !createdDate) return true;
  const date = new Date(createdDate);
  const now = new Date();

  if (range.filter === 'CUSTOM') {
    if (!range.from || !range.to) return true;
    const key = toDateKey(date);
    return key >= range.from && key <= range.to;
  }

  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const lastWeekStart = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() - 7);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const lastYearStart = new Date(now.getFullYear() - 1, 0, 1);

  switch (range.filter) {
    case 'THIS_WEEK': return date >= weekStart;
    case 'LAST_WEEK': return date >= lastWeekStart && date < weekStart;
    case 'THIS_MONTH': return date >= monthStart;
    case 'LAST_MONTH': return date >= lastMonthStart && date < monthStart;
    case 'THIS_YEAR': return date >= yearStart;
    case 'LAST_YEAR': return date >= lastYearStart && date < yearStart;
    default: return true;
  }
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
  const [leads, setLeads] = useState<KanbanLead[]>([]);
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
  const [isScrollLoading, setIsScrollLoading] = useState(false);
  const [loadedCount, setLoadedCount] = useState(BATCH_SIZE);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<string | null>(null);
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadLeads = useCallback(async () => {
    setIsInitialLoading(true);
    try {
      setLeads(await fetchKanbanLeads());
      setLoadedCount(BATCH_SIZE);
    } catch (error) {
      console.error('Error loading leads:', error);
      toast.error(error instanceof Error ? error.message : 'Unable to load leads.');
    } finally {
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
  }, []);

  /* -------------------- COLUMNS -------------------- */

  const columns = useMemo(() => {
    const term = searchKey.trim().toLowerCase();
    const filtered = leads.filter(lead =>
      (!term || lead.name.toLowerCase().includes(term) || lead.company.toLowerCase().includes(term))
      && matchesDateRange(lead.createdDate, appliedRange)
    );
    // Picklist order first, then any status leads have that the picklist no longer lists, so no
    // lead is ever left off the board.
    const extraStatuses = [...new Set(leads.map(lead => lead.status).filter(Boolean))]
      .filter(status => !picklistStatuses.includes(status));
    const statuses = [...picklistStatuses, ...extraStatuses];
    return statuses.flatMap((status, index) => {
      const columnLeads = filtered.filter(lead => lead.status === status);
      // Empty statuses stay hidden, except picklist values while dragging so they can take a drop
      if (columnLeads.length === 0 && !(draggingId && picklistStatuses.includes(status))) return [];
      return [{
        status,
        leads: columnLeads,
        visibleLeads: columnLeads.slice(0, loadedCount),
        colorClass: `${getColorClass(status, index)} fade-in`,
      }];
    });
  }, [leads, picklistStatuses, searchKey, appliedRange, loadedCount, draggingId]);

  // Leads shown on the board after search and date filters (for the toolbar count).
  const visibleLeadCount = columns.reduce((total, col) => total + col.leads.length, 0);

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
    setLoadedCount(BATCH_SIZE);
  }

  function handleApplyFilters() {
    if (isCustomDate && (!fromDate || !toDate)) {
      toast.warning('Missing Dates', {
        description: 'Please select both From and To dates for a custom range.',
      });
      return;
    }
    void loadLeads();
  }

  function handleSearchInput(value: string) {
    setSearchKey(value);
    setLoadedCount(BATCH_SIZE);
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
    setSelectedDateFilter('');
    setFromDate('');
    setToDate('');
    setIsCustomDate(false);
    applyRange(NO_DATE_RANGE);
  }

  /* -------------------- DRAG & DROP -------------------- */

  function setLeadStatus(leadId: string, status: string) {
    setLeads(current =>
      current.map(item => (item.id === leadId ? { ...item, status } : item))
    );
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
    const lead = leads.find(item => item.id === leadId);
    if (!lead || savingIds.has(leadId)) return;

    const oldStatus = lead.status;
    // Don't update if dropped in the same column
    if (oldStatus === newStatus) return;

    // Move the card right away; put it back if Salesforce rejects the change
    setLeadStatus(leadId, newStatus);
    setSavingIds(current => new Set(current).add(leadId));
    try {
      await uiApiRequest(`ui-api/records/${encodeURIComponent(leadId)}`, 'PATCH', {
        fields: { Status: newStatus },
      });
      toast.success('Success', { description: `Lead moved from ${oldStatus} to ${newStatus}` });
    } catch (error) {
      console.error('Error updating lead status:', error);
      setLeadStatus(leadId, oldStatus);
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

  // Each column scrolls on its own; nearing the end of any column loads the next batch.
  function handleColumnScroll(event: UIEvent<HTMLDivElement>) {
    const list = event.currentTarget;
    if (list.scrollTop + list.clientHeight >= list.scrollHeight - 100) {
      loadMoreForAllColumns();
    }
  }

  function loadMoreForAllColumns() {
    const hasMore = columns.some(col => loadedCount < col.leads.length);
    if (!hasMore || isScrollLoading) return;
    setIsScrollLoading(true);
    scrollTimer.current = setTimeout(() => {
      setLoadedCount(count => count + BATCH_SIZE);
      setIsScrollLoading(false);
      scrollTimer.current = null;
    }, 400);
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
                <Spinner className="size-8" />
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
                  <h2 className="column-header">{col.status} ({col.leads.length})</h2>

                  <div className="kanban-column-body" onScroll={handleColumnScroll}>
                  {draggingId && dragOverStatus === col.status
                    && !col.leads.some(lead => lead.id === draggingId) && (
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
                  {isScrollLoading && col.visibleLeads.length < col.leads.length && (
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
