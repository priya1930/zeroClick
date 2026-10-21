import { LightningElement, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { NavigationMixin } from 'lightning/navigation';
import getLeadsByStatus from '@salesforce/apex/LeadKanbanController.getLeadsByStatus';
import updateLeadStatus from '@salesforce/apex/LeadKanbanController.updateLeadStatus';

const BATCH_SIZE = 10;

export default class LeadKanbanBoard extends NavigationMixin(LightningElement) {

    /* -------------------- STATE -------------------- */

    @track columns = [];
    @track selectedDateFilter = '';
    @track fromDate = null;
    @track toDate = null;
    @track searchKey = '';
    @track isInitialLoading = true;
    @track isScrollLoading = false;
    @track activeFilters = [];
    @track isCustomDate = false;
    @track isFilterPanelOpen = false;

    allLeads = [];
    debounceTimeout;
    _closeTimer = null;

    STATUS_ORDER = ['New', 'Contacted', 'Engaged', 'Unqualified'];

    /* -------------------- DATE OPTIONS -------------------- */

    get dateOptions() {
        const opts = [
            { label: 'All Time',     value: '' },
            { label: 'This Week',    value: 'THIS_WEEK' },
            { label: 'Last Week',    value: 'LAST_WEEK' },
            { label: 'This Month',   value: 'THIS_MONTH' },
            { label: 'Last Month',   value: 'LAST_MONTH' },
            { label: 'This Year',    value: 'THIS_YEAR' },
            { label: 'Last Year',    value: 'LAST_YEAR' },
            { label: 'Custom Range', value: 'CUSTOM' }
        ];
        return opts.map(o => ({
            ...o,
            pillClass: `date-pill${this.selectedDateFilter === o.value ? ' date-pill-active' : ''}`
        }));
    }

    /* -------------------- INITIAL LOAD -------------------- */

    connectedCallback() {
        this.loadLeads();
    }

    disconnectedCallback() {
        if (this._closeTimer) {
            clearTimeout(this._closeTimer);
        }
    }

    async loadLeads() {
        this.isInitialLoading = true;
        try {
            const data = await getLeadsByStatus({
                searchKey: this.searchKey,
                dateFilter: this.selectedDateFilter,
                fromDate: this.fromDate,
                toDate: this.toDate
            });
            let flat = [];
            this.STATUS_ORDER.forEach(status => {
                flat.push(...(data[status] || []));
            });
            this.allLeads = flat;
            this.buildColumns(flat);
            this.updateActiveBadges();
        } catch (error) {
            console.error('Error loading leads:', error);
        }
        this.isInitialLoading = false;
    }

    /* -------------------- HOVER OPEN / CLOSE -------------------- */

    handleTriggerMouseEnter() {
        // Cancel any pending close when cursor enters the button
        if (this._closeTimer) {
            clearTimeout(this._closeTimer);
            this._closeTimer = null;
        }
        this.isFilterPanelOpen = true;
    }

    handleWrapperMouseEnter() {
        // Cancel pending close when cursor moves back anywhere inside the wrapper
        if (this._closeTimer) {
            clearTimeout(this._closeTimer);
            this._closeTimer = null;
        }
    }

    handleWrapperMouseLeave() {
        // Delay close so moving between button ↔ popup doesn't snap shut
        this._closeTimer = setTimeout(() => {
            this.isFilterPanelOpen = false;
            this._closeTimer = null;
        }, 150);
    }

    closeFilterPanel() {
        this.isFilterPanelOpen = false;
    }

    /* -------------------- FILTER HANDLING -------------------- */

    handleApplyFilters() {
        if (this.isCustomDate && (!this.fromDate || !this.toDate)) {
            this.dispatchEvent(new ShowToastEvent({
                title: 'Missing Dates',
                message: 'Please select both From and To dates for a custom range.',
                variant: 'warning'
            }));
            return;
        }
        this.loadLeads();
    }

    get hasActiveFilters() {
        return !!(this.selectedDateFilter || this.fromDate || this.toDate);
    }

    handleSearchInput(event) {
        this.searchKey = event.target.value;
        clearTimeout(this.debounceTimeout);
        this.debounceTimeout = setTimeout(() => {
            this.loadLeads();
        }, 400);
    }

    handleKeyDown(event) {
        if (event.key === 'Enter') {
            this.handleApplyFilters();
        }
    }

    handleClear() {
        this.searchKey = '';
        this.loadLeads();
    }

    handleDatePillClick(event) {
        const value = event.currentTarget.dataset.value;
        this.selectedDateFilter = value;
        if (value !== 'CUSTOM') {
            this.fromDate = null;
            this.toDate = null;
            this.isCustomDate = false;
            this.loadLeads();
        } else {
            this.isCustomDate = true;
        }
    }

    handleFromDateChange(event) {
        this.fromDate = event.detail.value;
        this.checkAndApplyCustomDates();
    }

    handleToDateChange(event) {
        this.toDate = event.detail.value;
        this.checkAndApplyCustomDates();
    }

    checkAndApplyCustomDates() {
        if (this.fromDate && this.toDate) {
            this.loadLeads();
            this.isCustomDate = false;
        }
    }

    clearAllFilters() {
        this.searchKey = '';
        this.selectedDateFilter = '';
        this.fromDate = null;
        this.toDate = null;
        this.isCustomDate = false;
        this.activeFilters = [];
        this.loadLeads();
    }

    /* -------------------- ACTIVE BADGES -------------------- */

    updateActiveBadges() {
        const badges = [];
        if (this.searchKey) {
            badges.push({ label: `Search: "${this.searchKey}"` });
        }
        if (this.selectedDateFilter) {
            if (this.selectedDateFilter === 'CUSTOM' && this.fromDate && this.toDate) {
                badges.push({ label: `Date: ${this.fromDate} → ${this.toDate}` });
            } else if (this.selectedDateFilter !== 'CUSTOM') {
                badges.push({ label: `Date: ${this.selectedDateFilter.replace(/_/g, ' ')}` });
            }
        }
        this.activeFilters = badges;
    }

    /* -------------------- BUILD COLUMNS -------------------- */

    buildColumns(source) {
        const columns = [];

        this.STATUS_ORDER.forEach(status => {
            const leads = source.filter(
                lead => lead.Status === status
            );

            if (leads.length > 0) {
                columns.push({
                    status: status,
                    leads: leads,
                    visibleLeads: leads.slice(0, BATCH_SIZE),
                    loadedCount: Math.min(
                        BATCH_SIZE,
                        leads.length
                    ),
                    count: leads.length,
                    colorClass: this.getColorClass(status) + ' fade-in'
                });
            }
        });

        this.columns = columns;
    }

    /* -------------------- DRAG & DROP -------------------- */

    handleDragStart(event) {
        event.dataTransfer.setData('text/plain', event.target.dataset.id);
    }

    handleDragOver(event) {
        event.preventDefault();
    }

    handleDragLeave() {}

    handleDragEnd() {}

    async handleDrop(event) {
        event.preventDefault();

        const leadId = event.dataTransfer.getData('text/plain');
        const newStatus = event.currentTarget.dataset.status;

        if (!leadId || !newStatus) {
            return;
        }

        const lead = this.allLeads.find(item => item.Id === leadId);

        if (!lead) {
            return;
        }

        const oldStatus = lead.Status;

        // Don't update if dropped in the same column
        if (oldStatus === newStatus) {
            return;
        }

        try {
            // Update Lead in Salesforce
            await updateLeadStatus({
                leadId: leadId,
                newStatus: newStatus
            });

            // Update local Kanban data
            this.allLeads = this.allLeads.map(item => {
                if (item.Id === leadId) {
                    return {
                        ...item,
                        Status: newStatus
                    };
                }

                return item;
            });

            // Rebuild only the Kanban
            this.buildColumns(this.allLeads);

            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Success',
                    message: `Lead moved from ${oldStatus} to ${newStatus}`,
                    variant: 'success'
                })
            );

        } catch (error) {
            console.error('Error updating lead status:', error);

            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error',
                    message: error.body?.message || error.message,
                    variant: 'error'
                })
            );
        }
    }
    /* -------------------- LAZY LOADING -------------------- */

    handleBoardScroll(event) {
        const board = event.target;
        if (board.scrollTop + board.clientHeight >= board.scrollHeight - 100) {
            this.loadMoreForAllColumns();
        }
    }

    loadMoreForAllColumns() {
        const hasMore = this.columns.some(col => col.loadedCount < col.leads.length);
        if (!hasMore || this.isScrollLoading) return;
        this.isScrollLoading = true;
        setTimeout(() => {
            this.columns = this.columns.map(col => {
                if (col.loadedCount < col.leads.length) {
                    col.loadedCount = Math.min(col.loadedCount + BATCH_SIZE, col.leads.length);
                    col.visibleLeads = col.leads.slice(0, col.loadedCount);
                }
                return col;
            });
            this.isScrollLoading = false;
        }, 400);
    }

    /* -------------------- NAVIGATION -------------------- */

    navigateToLeads() {
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: {
                objectApiName: 'Lead',
                actionName: 'list'
            },
            state: {
                filterName: 'Recent'
            }
        });
    }

    navigateToLeadsTab() {
        this.dispatchEvent(
            new CustomEvent('switchtab', {
                detail: { selected: 'Leads' },
                bubbles: true,
                composed: true
            })
        );
    }

    navigateToRecord(event) {
        event.preventDefault();
        event.stopPropagation();
        const recordId = event.currentTarget.dataset.id;
        if (!recordId) return;
        this[NavigationMixin.GenerateUrl]({
            type: 'standard__recordPage',
            attributes: {
                recordId,
                objectApiName: 'Lead',
                actionName: 'view'
            }
        }).then(url => {
            window.open(url, '_blank');
        });
    }

    /* -------------------- STATUS COLOR -------------------- */

    getColorClass(status) {
        switch (status.toLowerCase()) {
            case 'new':         return 'new';
            case 'contacted':   return 'contacted';
            case 'engaged':     return 'engaged';
            case 'unqualified': return 'unqualified';
            default:            return 'default';
        }
    }

    ListIconBut() {
        const selectEvent = new CustomEvent('messagefromchild', {
            detail: true
        });
        this.dispatchEvent(selectEvent);
    }
}