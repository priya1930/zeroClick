import { LightningElement, api, track } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import getLeadData from '@salesforce/apex/LeadController.getLeadData';
import getLeadFieldSetFields from '@salesforce/apex/LeadController.getLeadImportData';
import getUserSelectedColumns from '@salesforce/apex/LeadController.getUserSelectedColumns';
import getTotalLeadCount from '@salesforce/apex/LeadController.getTotalLeadCount';
import getDefaultColumns from '@salesforce/apex/LeadController.getDefaultColumns';
import getLeadAIData from '@salesforce/apex/LeadController.getLeadAIData';

import USER_ID from '@salesforce/user/Id';
import { countriesWithFlags } from 'c/constants';

export default class DataTable extends NavigationMixin(LightningElement) {
    @api fieldSetName = 'zeroClickDashboardFields';
    @api filtersData;
    @track columns = [];
    @track displayedRows = [];
    @track allRows = [];
    @track isLoading = false;
    @track openSlider = false;
    @track sendLeadDataToChild = null;
    @track showExportButton = true;

    @track searchValue = '';
    @track recentSearches = [];
    @track showSearchDropdown = false;
    @track searchSuggestions = [];

    offset = 0;
    batchSize = 20;
    allDataLoaded = false;
    //export data logic
    @track exportAllData = [];
    @track totalExportRecords = 0;
    @track totalLazyLoadRecord = 0;

    @track searchValue = '';
    @track showClearButton = false;
    // row selection 
    @track selectedRowIds = new Set();
    @track allSelectedIds = [] // done

    // lead score slider
    @track openLeadScoreSlider = false;
    @track leadScoreData = null;


    connectedCallback() {
        console.log('DataTable connectedCallback — fieldSetName:', this.fieldSetName);
        this.loadColumnsFromMetadata();
        this.loadTotalCount();
        this.loadWholeDataWithFilterAndWithoutFilter();
    }


    // for company information 

    // parentComponent.js
    handleRowMouseEnter(event) {
        this.hoveredCompany = event.currentTarget.dataset; // or your record object
        this.showProfile = true;
    }
    handleProfileClose() {
        this.showProfile = false;
    }


    // 

    get noData() {
        return !this.isLoading && this.displayedRows.length === 0;
    }

    handleNameClick(event) {
        event.stopPropagation();
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        this.navigateToRecord(id);
    }

    navigateToRecord(recordId) {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId,
                objectApiName: 'Lead',
                actionName: 'view'
            }
        });
    }

    /* ----------------- SEARCH & RECENT ----------------- */
    handleSearchInput(event) {
        this.searchValue = event.detail;
        this.showClearButton = this.searchValue.length > 0;

        const key = this.searchValue.toLowerCase().trim();

        if (key) {
            this.searchSuggestions = this.allRows
                .map(r => r.__raw?.Name)
                .filter(Boolean)
                .filter((v, i, a) => a.indexOf(v) === i && v.toLowerCase().includes(key))
                .slice(0, 5);
        } else {
            this.searchSuggestions = [];
        }

        this.applySearchFilter();
    }

    handleSearchFocus() {
        this.showSearchDropdown = true;
        this.showClearButton = this.searchValue.length > 0;
    }

    handleSearchBlur() {
        this.showClearButton = this.searchValue.length > 0;
        setTimeout(() => (this.showSearchDropdown = false), 150);
    }
    // handleClear() {
    //     this.searchValue = '';
    //     this.searchSuggestions = [];
    //     this.showClearButton = false;
    //     const input = this.template.querySelector('.search-input');
    //     if (input) {
    //         input.value = '';
    //     }
    //     this.handleSearchInput({ target: { value: '' } });

    // }
    handleClear(event) {
        this.searchValue = event.detail;
        this.searchSuggestions = [];
        this.showClearButton = false;
        this.applySearchFilter();
    }

    handleSaveSearch() {
        const val = String(this.searchValue || '').trim();
        console.log('val:::::84::  ', val);
        if (!val) return;
        if (!this.recentSearches.includes(val)) {
            this.recentSearches.unshift(val);
            if (this.recentSearches.length > 8) this.recentSearches.pop();
            localStorage.setItem('recentLeadSearches', JSON.stringify(this.recentSearches));
        }
        this.showSearchDropdown = false;
    }

    handleSelectSearch(event) {
        // const selected = event.target.textContent;
        const selected = event.target.dataset.id;
        console.log(selected);
        if (!selected) return;
        this.searchValue = selected;
        this.showSearchDropdown = false;
        this.searchSuggestions = [];
        this.applySearchFilter();
    }

    handleFiltersUpdate(event) {
        let data = { ...event.detail };

        if (!data.owner) {
            data.owner = [];
        }

        this.filtersData = data;

        // 🔥 FULL RESET
        this.offset = 0;
        this.allRows = [];
        this.displayedRows = [];
        this.allDataLoaded = false;
        this.totalLazyLoadRecord = 0;
        this.totalExportRecords = 0;

        this.loadTotalCount();
        this.loadWholeDataWithFilterAndWithoutFilter();
        this.loadMore();
    }


    handleScroll(event) {
        if (this.isLoading || this.allDataLoaded) return;

        const t = event.target;
        if (t.scrollTop + t.clientHeight >= t.scrollHeight - 10) {
            this.loadMore();
        }
    }

    //  get select lead 
    get selectedLeadsCount() {
        return this.selectedRowIds.size;
    }

    /* ---------------- sorting ---------------- */
    handleSort(event) {
        const column = event.currentTarget.dataset.column;
        if (!column) return;
        const colIndex = this.columns.findIndex(c => c.apiName === column);
        if (colIndex < 0) return;
        const col = this.columns[colIndex];
        col._direction = col._direction === 'asc' ? 'desc' : 'asc';
        const isAsc = col._direction === 'asc';

        this.allRows = [...this.allRows].sort((a, b) => {
            const va = String(a.cells[colIndex].value || '').toLowerCase();
            const vb = String(b.cells[colIndex].value || '').toLowerCase();
            return va > vb ? (isAsc ? 1 : -1) : va < vb ? (isAsc ? -1 : 1) : 0;
        });
        console.log('this.allRows ::136::: ', this.allRows.length);

        this.columns = this.columns.map(c => ({
            ...c,
            label: c.label === 'OwnerId' ? 'Lead Id' : c.label,
            ascClass: c.apiName === column && c._direction === 'asc' ? 'sort-icon active' : 'sort-icon',
            descClass: c.apiName === column && c._direction === 'desc' ? 'sort-icon active' : 'sort-icon'
        }));
        console.log('OUTPUT :this.columns ', this.columns);

        this.applySearchFilter();
    }

    applyFilters(filters) {
        // Example: apply by name, country, etc.
        let filtered = this.allLeads || [];
        console.log('all leads ', this.allLeads);
        if (filters.name) {
            filtered = filtered.filter(row =>
                row.cells.some(cell => cell.key === 'Name' && cell.value.toLowerCase().includes(filters.name.toLowerCase()))
            );
        }
        if (filters.country) {
            filtered = filtered.filter(row =>
                row.cells.some(cell => cell.key === 'Country' && cell.value === filters.country)
            );
        }

        this.displayedRows = filtered;
    }

    // Slider logic for company and lead 

    handleCompanyHoverIn(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;

        const selectedRow = this.displayedRows.find(row => row.Id === id);
        if (selectedRow) {
            this.sendLeadDataToChild = selectedRow.__raw;
            this.openSlider = true;
            this.openLeadScoreSlider = false;

            // clear close timer
            clearTimeout(this._closeTimer);
            this._isHovering = true;
        }
    }
    handleCompanyHoverOut(event) {
        // pointerleave can bubble from children, so check relatedTarget
        const related = event.relatedTarget;
        if (related && this.template.contains(related)) return;

        this._isHovering = false;
        clearTimeout(this._closeTimer);
        this._closeTimer = setTimeout(() => {
            if (!this._isHovering) {
                this.openSlider = false;
                this.sendLeadDataToChild = null;
            }
        }, 20);
    }
    handleSliderMouseEnter() {
        this._isHovering = true;
        clearTimeout(this._closeTimer);
    }

    handleSliderMouseLeave(event) {
        const related = event.relatedTarget;
        if (related && this.template.contains(related)) return;

        this._isHovering = false;
        clearTimeout(this._closeTimer);
        this._closeTimer = setTimeout(() => {
            if (!this._isHovering) {
                // this.openSlider = false;
                this.openLeadScoreSlider = false;
                this.leadScoreData = null;
                this.sendLeadDataToChild = null;
            }
        }, 50);
    }

    handleSliderClose() {
        this.openSlider = false;
        this.sendLeadDataToChild = null;
    }
    handleLeadScoreSliderClose() {
        this.openLeadScoreSlider = false;
        this.leadScoreData = null;
    }

    get showSpinner() {
        return this.isLoading;
    }


    /* --------------- UI helpers & theme --------------- */
    get hoveredLeadInitial() {
        return (this.hoveredLead && this.hoveredLead.Name) ? this.hoveredLead.Name.charAt(0).toUpperCase() : 'L';
    }
    async loadColumnsFromMetadata() {
        try {
            console.log('DataTable loadColumnsFromMetadata entered try AD 317');
            console.log('Loading columns for user:', USER_ID);

            let fs = await getUserSelectedColumns({ userId: USER_ID });
            console.log("getUserSelectedColumns AD 321",getUserSelectedColumns);

            if (!fs || fs.length === 0) {
                console.warn('No user-specific columns found. Loading default columns...');
                fs = await getDefaultColumns();
            }

            if (!fs || fs.length === 0) {
                console.error('No default metadata found. DataTable will be empty.');
                this.columns = [];
                return;
            }

            this.columns = fs.map(f => ({
                // label: f.label,
                label: f.label === 'Owner ID' ? 'Lead Owner' : f.label === 'Street' ? 'Address' : f.label,
                apiName: f.apiName,
                align: 'text-left',
                ascClass: 'sort-icon',
                descClass: 'sort-icon',
                isCountry: (f.apiName || '').toLowerCase().includes('country'),
                isOwner: (f.apiName || '').toLowerCase().includes('owner'),
                isStatus: (f.apiName || '').toLowerCase() === 'status',
                isName: (f.apiName || '').toLowerCase() === 'name',
                isCompany: (f.apiName || '').toLowerCase().includes('company'),
                isDate: (f.apiName || '').toLowerCase().includes('date'),
                isLeadScore: (f.apiName || '').toLowerCase().includes('leadscore')
            }));

            // reset state
            this.offset = 0;
            this.allRows = [];
            this.displayedRows = [];
            this.allDataLoaded = false;

            await this.loadMore();
            console.log("loadMore AD 357", this.loadMore);

        } catch (err) {
            console.error('Error loading metadata columns:', err);
        }
    }
    // export data logic
    async loadWholeDataWithFilterAndWithoutFilter() {
        try {
            const filtersJSON = this.filtersData && Object.keys(this.filtersData || {}).length > 0
                ? JSON.stringify(this.filtersData)
                : null;
            console.log("filtersData 366", this.filtersData);
            
            const result = await getLeadFieldSetFields({
                fieldSetName: this.fieldSetName,
                filtersJSON: filtersJSON
            });
               console.log("result AD 372 dataTable", result); 
            let rows = [];

            if (Array.isArray(result)) {
                rows = result;
            } else if (result?.records && Array.isArray(result.records)) {
                rows = result.records;
            } else if (result?.data && Array.isArray(result.data)) {
                rows = result.data;
            } else {
                const arr = Object.values(result || {}).find(v => Array.isArray(v));
                rows = Array.isArray(arr) ? arr : [];
            }

            console.log("exportAllData AD 389", this.exportAllData);
            this.exportAllData = rows;
            // this.showExportButton = rows.length > 0;

        } catch (error) {
            console.error('Error calling export method:', error);
        }
    }

    async loadTotalCount() {
        try {
            const filtersJSON =
                this.filtersData && Object.keys(this.filtersData || {}).length > 0
                    ? JSON.stringify(this.filtersData)
                    : null;

            const count = await getTotalLeadCount({ filtersJSON });
            console.log("the count is AD 405 ", count);
            this.totalExportRecords = count || 0;

            // 🔥 If no backend records → reset visible counter
            if (this.totalExportRecords === 0) {
                this.totalLazyLoadRecord = 0;
            }
            
            console.log("totalExportRecords AD 413",this.totalExportRecords);
            console.log('🔥 TOTAL DB RECORDS:', this.totalExportRecords);

        } catch (error) {
            console.error(error);
            this.totalExportRecords = 0;
            this.totalLazyLoadRecord = 0;
        }
    }

    async loadMore() {
        if (this.allDataLoaded || this.isLoading) return;

        this.isLoading = true;

        try {
            const filtersJSON =
                this.filtersData && Object.keys(this.filtersData || {}).length > 0
                    ? JSON.stringify(this.filtersData)
                    : null;

            const result = await getLeadData({
                fieldSetName: this.fieldSetName,
                offsetSize: this.offset,
                limitSize: this.batchSize,
                filtersJSON
            });
            console.log('result :::: 658 :::  ', JSON.stringify(result));

            let rowsSource = [];

            if (!result) rowsSource = [];
            else if (Array.isArray(result)) rowsSource = result;
            else if (result.records && Array.isArray(result.records)) rowsSource = result.records;
            else if (result.data && Array.isArray(result.data)) rowsSource = result.data;
            else {
                const arr = Object.values(result).find(v => Array.isArray(v));
                rowsSource = Array.isArray(arr) ? arr : [];
            }

            // 🚨 If no data returned
            if (!rowsSource || rowsSource.length === 0) {
                this.allDataLoaded = true;

                if (this.allRows.length === 0) {
                    this.totalLazyLoadRecord = 0;
                    this.displayedRows = [];
                }

                return;
            }

            const mapped = rowsSource.map(rec => {
                const row = {
                    Id: rec.Id,
                    rowClass: 'row-default',
                    __raw: rec,
                    isSelected: this.selectedRowIds.has(rec.Id),
                    cells: []
                };

                this.columns.forEach(col => {
                    const rawVal = this.getFieldValue(rec, col.apiName);

                    let value;

                    if (rawVal === null || rawVal === undefined || rawVal === '') {
                        value = 'N/A';
                    } else if (typeof rawVal === 'object') {
                        value = rawVal.Name ?? rawVal.name ?? rawVal.label ?? 'N/A';
                    } else {
                        value = String(rawVal);
                    }

                    value = this.sanitizeValue(value);

                    const cell = {
                        key: col.apiName,
                        label: col.label,
                        value,
                        isPlain: true,
                        isEmail: false,
                        isPhone: false,
                        isUrl: false,
                        isCountry: col.isCountry,
                        isOwner: col.isOwner,
                        isStatus: col.isStatus,
                        isName: col.isName,
                        isCompany: col.isCompany,
                        isLeadScore: col.isLeadScore,
                        align: col.align,
                        flag: '',
                        ownerPhoto: '',
                        statusClass: ''
                    };

                    // EMAIL
                    if (col.apiName.toLowerCase().includes('email') && value !== 'N/A') {
                        cell.isEmail = true;
                        cell.isPlain = false;
                        cell.link = 'mailto:' + value;
                    }

                    // PHONE
                    else if (col.apiName.toLowerCase().includes('phone') && value !== 'N/A') {
                        cell.isPhone = true;
                        cell.isPlain = false;
                        cell.link = 'tel:' + value.replace(/\s+/g, '');
                    }

                    // URL
                    else if (col.apiName.toLowerCase().includes('website') && value !== 'N/A') {
                        cell.isUrl = true;
                        cell.isPlain = false;
                        let u = value;
                        if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
                        cell.link = u;
                        cell.target = '_blank';
                    }

                    // OWNER
                    if (col.isOwner) {
                        cell.value = rec.Owner?.Name || 'Unknown';
                        cell.ownerPhoto = rec.Owner?.FullPhotoUrl || '';
                        cell.isPlain = false;
                    }

                    // LEAD SCORE
                    if (col.isLeadScore) {
                        let score = Number(rawVal);
                        if (isNaN(score)) score = 0;

                        cell.value = score;
                        cell.isPlain = false;

                        if (score <= 30) cell.scoreClass = 'lead-score low';
                        else if (score <= 70) cell.scoreClass = 'lead-score medium';
                        else cell.scoreClass = 'lead-score high';
                    }

                    // COUNTRY
                    if (col.isCountry) {
                        if (value !== 'N/A') {
                            const country = countriesWithFlags?.countries?.find(
                                c => c.name?.toLowerCase() === value.toLowerCase()
                            );
                            cell.flag = country ? country.flagPng_256 : '';
                        }
                        cell.isPlain = false;
                    }

                    // STATUS
                    if (col.isStatus) {
                        cell.statusClass = this.getStatusClass(value);
                        cell.isPlain = false;
                    }

                    if (col.isName || col.isCompany) {
                        cell.isPlain = false;
                    }

                    row.cells.push(cell);
                });

                return row;
            });

            this.allRows = [...this.allRows, ...mapped];
            this.offset += this.batchSize;

            // 🔥 Critical Fix
            this.totalLazyLoadRecord = this.allRows.length;

            this.applySearchFilter();

        } catch (err) {
            console.error('Error loading leads:', err);
        } finally {
            this.isLoading = false;
        }
    }



    // applySearchFilter() {
    //     // simple pass-through: no search => show all rows
    //     console.log('totalLazyLoadRecord::502 ::: ', this.totalLazyLoadRecord);
    //     const key = String(this.searchValue || '').toLowerCase().trim();
    //     if (!key) {
    //         this.displayedRows = [...this.allRows];
    //         this.totalLazyLoadRecord = this.displayedRows.length || 0;
    //         console.log('applySearchFilter::507::', this.displayedRows.length);

    //                 return;
    //             }
    //             console.log('totalLazyLoadRecord::511::: ', this.totalLazyLoadRecord);
    //             this.displayedRows = this.allRows.filter(r =>
    //                 r.cells.some(cell => String(cell.value || '').toLowerCase().includes(key))
    //             );
    //             // this.totalLazyLoadRecord = this.displayedRows.length || 0;
    //             // console.log('applySearchFilter (filtered) -> displayedRows length:', this.displayedRows.length);
    // }
    applySearchFilter() {
        const key = String(this.searchValue || '').toLowerCase().trim();

        // 🚨 No data in backend
        // if (this.totalExportRecords === 0) {
        //     this.displayedRows = [];
        //     this.totalLazyLoadRecord = 0;
        //     return;
        // }
        if (this.allRows.length === 0) {
            this.displayedRows = [];
            this.totalLazyLoadRecord = 0;
            return;
        }

        // 🔥 No search
        if (!key) {
            this.displayedRows = [...this.allRows];
            this.totalLazyLoadRecord = this.allRows.length;
            return;
        }

        const filtered = this.allRows.filter(row =>
            row.cells.some(cell =>
                String(cell.value || '').toLowerCase().includes(key)
            )
        );

        this.displayedRows = filtered;

        // Show visible count
        this.totalLazyLoadRecord = filtered.length;
    }


    // keep your existing helpers below (getFieldValue, sanitizeValue, getStatusClass, etc.)

    getFieldValue(rec, apiName) {
        if (!rec || !apiName) return '';
        if (apiName.includes('.')) {
            const parts = apiName.split('.');
            let cur = rec;
            for (const p of parts) {
                if (cur == null) return '';
                cur = cur[p];
            }
            return cur;
        }
        return rec[apiName];
    }

    sanitizeValue(val) {
        // if (!val) return '';
        if (!val || val === 'N/A') return val;
        const s = String(val).trim();
        // remove simple duplicate patterns
        const parts = s.split(/\s+/);
        if (parts.length === 2 && parts[0].toLowerCase() === parts[1].toLowerCase()) return parts[0];
        if (s.length >= 4) {
            const half = Math.floor(s.length / 2);
            const first = s.slice(0, half);
            const second = s.slice(half);
            if (first.toLowerCase() === second.toLowerCase()) return first;
        }
        return s;
    }

    getStatusClass(status) {
        switch ((status || '').toString()) {
            case 'Qualified': return 'badge badge-qualified';
            case 'Unqualified': return 'badge badge-unqualified';
            case 'Contacted': return 'badge badge-contacted';
            case 'Open': return 'badge badge-open';
            default: return 'badge badge-default';
        }
    }

    // row selection 
    handleRowSelect(event) {
        const id = event.target.dataset.id;
        // const checked = event.target.checked;
        const checked = event.detail.checked;
        if (checked) {
            this.selectedRowIds.add(id);
            console.log('this.selectedRowIds in if condition 603' , this.selectedRowIds);
            console.log('id 695 ' + id);
            console.log('this.selectedRowIds:', [...this.selectedRowIds]);
            console.log('checked' + checked);
            // this.allSelectedIds = [...this.selectedRowIds] // done

            console.log('OUTPUT : this.allSelectedIds length ', this.allSelectedIds.length);
        } else {
            this.selectedRowIds.delete(id);
            console.log('this.selectedRowIds in else condition 606' + this.selectedRowIds);
            console.log('OUTPUT : this.allSelectedIds else length  ', this.allSelectedIds.length);
        }
        this.allSelectedIds = [...this.selectedRowIds]
        console.log('length of selected records ', this.allSelectedIds.length);

        this.syncRowSelection();
    }




    handleSelectAll(event) {
        const checked = event.target.checked;
        // const checked = event.detail.checked;
        if (checked) {
            this.displayedRows.forEach(row => {
                this.selectedRowIds.add(row.Id);
                row.isSelected = true;
            });
        } else {
            this.displayedRows.forEach(row => {
                this.selectedRowIds.delete(row.Id);
                row.isSelected = false;
            });
        }

        this.displayedRows = [...this.displayedRows];
        console.log(' this.displayedRows.length ', this.displayedRows.length);

        this.allSelectedIds = [...this.selectedRowIds];
        console.log('handle select all length :: ', this.allSelectedIds.length);
    }

    syncRowSelection() {
        this.displayedRows = this.displayedRows.map(row => ({
            ...row,
            isSelected: this.selectedRowIds.has(row.Id)
        }));
        console.log('OUTPUT displayedRows : ', this.displayedRows);
    }

    get isAllSelected() {
        return (
            this.displayedRows.length > 0 &&
            this.displayedRows.every(row => this.selectedRowIds.has(row.Id))
        );
    }

    get selectedLeadIds() {
        console.log('getter 645' + this.selectedRowIds);
        return Array.from(this.selectedRowIds);
    }

    // lead score slider
    // handleLeadScoreHoverIn(event) {
    //     const id = event.currentTarget.dataset.id;
    //     if (!id) return;

    //     const row = this.displayedRows.find(r => r.Id === id);
    //     if (!row) return;

    //     this.leadScoreData = row.__raw;
    //     this.openLeadScoreSlider = true;

    //     clearTimeout(this._closeTimer);
    //     this._isHovering = true;
    // }
    async handleLeadScoreHoverIn(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;

        const row = this.displayedRows.find(r => r.Id === id);
        if (!row) return;

        // clone base data from field set
        let lead = { ...row.__raw };

        try {
            const aiData = await getLeadAIData({ leadId: id });

            // merge AI fields without touching table fields
            lead = { ...lead, ...aiData };

        } catch (e) {
            console.error('Failed to load AI data', e);
        }

        this.leadScoreData = lead;
        this.openLeadScoreSlider = true;
        this.openSlider = false;

        clearTimeout(this._closeTimer);
        this._isHovering = true;
    }


    handleLeadScoreHoverOut(event) {
        const related = event.relatedTarget;
        if (related && this.template.contains(related)) return;

        this._isHovering = false;
        clearTimeout(this._closeTimer);
        this._closeTimer = setTimeout(() => {
            if (!this._isHovering) {
                this.openLeadScoreSlider = false;
                this.leadScoreData = null;
            }
        }, 20);
    }

    // handleRefresh() {
    //     // Reset pagination & state
    //     this.offset = 0;
    //     this.allRows = [];
    //     this.displayedRows = [];
    //     this.allDataLoaded = false;

    //     // Reload fresh data
    //     this.loadMore();
    //     this.loadWholeDataWithFilterAndWithoutFilter();
    // }
    handleRefresh() {
        this.offset = 0;
        this.allRows = [];
        this.displayedRows = [];
        this.allDataLoaded = false;
        this.totalLazyLoadRecord = 0;

        this.loadTotalCount();
        this.loadWholeDataWithFilterAndWithoutFilter();
        this.loadMore();
    }


    handleClearSelection() {
        // Clear Set
        this.selectedRowIds.clear();

        // Clear array passed to child
        this.allSelectedIds = [];

        // Uncheck UI rows
        this.displayedRows = this.displayedRows.map(row => ({
            ...row,
            isSelected: false
        }));
    }


    // 

    connectedCallback() {
        console.log('DataTable connectedCallback — fieldSetName:', this.fieldSetName);
        this.loadColumnsFromMetadata();
        this.loadTotalCount();
        this.loadWholeDataWithFilterAndWithoutFilter();

        // Add outside click listener
        this._handleOutsideClick = this.handleOutsideClick.bind(this);
        document.addEventListener('click', this._handleOutsideClick);
    }

    disconnectedCallback() {
        document.removeEventListener('click', this._handleOutsideClick);
    }

    handleOutsideClick(event) {
    // If no slider is open, do nothing
    if (!this.openSlider && !this.openLeadScoreSlider) return;

    const sliderWrap = this.template.querySelector('.slider-wrap');

    const isInsideSlider =
        sliderWrap && sliderWrap.contains(event.target);

    const isCompanyCell =
        event.target.closest &&
        event.target.closest('[data-field="Company"]');

    const isLeadScoreCell =
        event.target.closest &&
        event.target.closest('[data-field="LeadScore"]');

    // If clicked outside everything → close BOTH sliders
    if (!isInsideSlider && !isCompanyCell && !isLeadScoreCell) {
        this.openSlider = false;
        this.sendLeadDataToChild = null;

        this.openLeadScoreSlider = false;
        this.leadScoreData = null;
    }
}
  
    //  dispaly selected text
    get displayText() {
    if (this.selectedLeadsCount > 0) {
        return `Selected leads ${this.selectedLeadsCount} out of ${this.totalExportRecords}`;
    }
    return `Total leads ${this.totalLazyLoadRecord} out of ${this.totalExportRecords}`;   
}


    //  for recent search
//     handleSave(event) {
//     const value = event.detail;

//     this.recentSearches = [value, ...this.recentSearches.filter(v => v !== value)].slice(0, 5);
// }


}