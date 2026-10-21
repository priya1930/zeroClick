import { LightningElement, track } from 'lwc';
import REGIOIMAGES from '@salesforce/resourceUrl/regions';
import getPicklistValues from '@salesforce/apex/LeadController.getPicklistValues';
import getLeadOwners from '@salesforce/apex/LeadController.getLeadOwners';
import zeroClickButtonsPermissions from '@salesforce/customPermission/Export_Import_CSV';

export default class FilterPills extends LightningElement {

    filterOpen = false;
    hamburgerMenu = true;
    _closeTimer = null;

    // ── HOVER OPEN/CLOSE ─────────────────────────────────────────────────────

    handleTriggerMouseEnter(event) {
        event.stopPropagation();
        // Cancel any pending close if user re-enters quickly
        if (this._closeTimer) {
            clearTimeout(this._closeTimer);
            this._closeTimer = null;
        }
        this.filterOpen = true;
    }

    handleWrapperMouseEnter() {
        // Cancel pending close when cursor moves back inside the wrapper
        if (this._closeTimer) {
            clearTimeout(this._closeTimer);
            this._closeTimer = null;
        }
    }

    handleWrapperMouseLeave() {
        // Delay close so moving between pill → hover-card doesn't snap shut
        this._closeTimer = setTimeout(() => {
            this.filterOpen = false;
            this.filters = this.filters.map(f => ({ ...f, showCard: false }));
            this.activeFilterId = null;
            this.hoveredPillId = null;
            this._closeTimer = null;
        }, 150);
    }

    // ─────────────────────────────────────────────────────────────────────────

    handleLocationChange(event) {
        const locationData = event.detail;

        this.companyInputs = {
            ...this.companyInputs,
            location: locationData
        };

        this.updateSelectedFilters();
    }

    disconnectedCallback() {
        if (this._closeTimer) {
            clearTimeout(this._closeTimer);
        }
    }

    get canExport() {
        return zeroClickButtonsPermissions;
    }

    get computedFilterClass() {
        return this.filterOpen ? 'filter-container show' : 'filter-container';
    }

    @track selectedFilters = {};
    @track companyInputs = { name: '' };
    @track peopleInputs = {};
    @track length;
    @track ownerOptions = [];
    @track selectedOwner = [];
    @track activeFilterId = null;

    @track filters = [
        { id: 1, label: 'Company', iconName: 'standard:account', showCard: false, isCompany: true, cardPositionStyle: '' },
        { id: 2, label: 'Industry', iconName: 'standard:inbox', showCard: false, isIndustry: true, cardPositionStyle: '' },
        { id: 3, label: 'Revenue', iconName: 'utility:check', showCard: false, isRevenue: true },
        { id: 4, label: 'Technology', iconName: 'utility:world', showCard: false, isTechnology: true },
        { id: 5, label: 'People', iconName: 'standard:contact', showCard: false, isPeople: true },
        { id: 6, label: 'Owner', iconName: 'standard:user', showCard: false, isOwner: true },
        { id: 7, label: 'Date', iconName: 'utility:event', showCard: false, isDate: true }
    ];

    @track locations = [
        { name: 'North America', img: `${REGIOIMAGES}/Regions/northamerica.jpg`, selected: false },
        { name: 'Europe', img: `${REGIOIMAGES}/Regions/europe.jpg`, selected: false },
        { name: 'Asia', img: `${REGIOIMAGES}/Regions/asia.jpeg`, selected: false },
        { name: 'South America', img: `${REGIOIMAGES}/Regions/southamerica.png`, selected: false },
        { name: 'Africa & Middle East', img: `${REGIOIMAGES}/Regions/africa&middleeast.png`, selected: false },
        { name: 'Oceania', img: `${REGIOIMAGES}/Regions/oceania.jpg`, selected: false }
    ];

    @track categories = [];
    @track fundingOptions = [];
    @track techOptions = [];

    @track dateFilter = {
        type: null,
        from: null,
        to: null
    };

    handleDatePreset(event) {
        const preset = event.currentTarget.dataset.value;

        const today = new Date();
        let from, to;

        switch (preset) {

            case 'TODAY':
                from = new Date(today);
                to   = new Date(today);
                break;

            case 'YESTERDAY': {
                const d = new Date(today);
                d.setDate(d.getDate() - 1);
                from = to = d;
                break;
            }

            case 'TOMORROW': {
                const d = new Date(today);
                d.setDate(d.getDate() + 1);
                from = to = d;
                break;
            }

            case 'LAST_WEEK':
                to = new Date(today);
                from = new Date(today);
                from.setDate(from.getDate() - 7);
                break;

            case 'THIS_MONTH':
                from = new Date(today.getFullYear(), today.getMonth(), 1);
                to   = new Date(today.getFullYear(), today.getMonth() + 1, 0);
                break;

            case 'LAST_MONTH':
                from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                to   = new Date(today.getFullYear(), today.getMonth(), 0);
                break;

            case 'THIS_YEAR':
                from = new Date(today.getFullYear(), 0, 1);
                to   = new Date(today.getFullYear(), 11, 31);
                break;

            case 'LAST_YEAR':
                from = new Date(today.getFullYear() - 1, 0, 1);
                to   = new Date(today.getFullYear() - 1, 11, 31);
                break;
        }

        this.dateFilter = {
            type: preset,
            from: this.formatDate(from),
            to: this.formatDate(to)
        };

        this.updateSelectedFilters();
    }

    formatDate(date) {
        return date.toISOString().split('T')[0];
    }

    handleDateChange(event) {
        const field = event.target.dataset.field;

        this.dateFilter = {
            ...this.dateFilter,
            type: 'CUSTOM',
            [field]: event.target.value
        };

        this.updateSelectedFilters();
    }

    connectedCallback() {
        if (!this.canExport) {
            this.filters = this.filters.filter(f => !f.isOwner);
        }
        this.loadCategoriesOptions();
        this.loadFundingOptions();
        this.loadTechnologyOptions();
        this.loadOwners();
    }

    handleOwnerSelect(event) {
        const ownerId = event.currentTarget.dataset.id;

        if (this.selectedOwner.includes(ownerId)) {
            this.selectedOwner = this.selectedOwner.filter(id => id !== ownerId);
        } else {
            this.selectedOwner = [...this.selectedOwner, ownerId];
        }

        this.updateSelectedFilters();
    }

    async loadOwners() {
        try {
            const owners = await getLeadOwners();
            this.ownerOptions = owners.map(o => ({
                label: o.Name,
                value: o.Id
            }));
            if (this.ownerOptions.length === 0) {
                this.ownerOptions = [{ label: 'No Owners Available', value: null }];
            }
        } catch (error) {
            console.error('Error loading owners', error);
        }
    }

    async loadCategoriesOptions() {
        try {
            const values = await getPicklistValues({ fieldName: 'Industry' });
            this.categories = values.map((label, index) => ({
                id: index + 1,
                label,
                selected: false
            }));
        } catch (error) {
            console.error('Error fetching funding picklist:', error);
        }
    }

    async loadFundingOptions() {
        try {
            const values = await getPicklistValues({ fieldName: 'Funding_stage__c' });
            this.fundingOptions = values.map((label, index) => ({
                id: index + 1,
                label,
                selected: false
            }));
        } catch (error) {
            console.error('Error fetching funding picklist:', error);
        }
    }

    async loadTechnologyOptions() {
        try {
            const values = await getPicklistValues({ fieldName: 'Technology__c' });
            this.techOptions = values.map((label, index) => ({
                id: index + 1,
                label,
                selected: false
            }));
        } catch (error) {
            console.error('Error fetching technology picklist:', error);
        }
    }

    get categoriesWithClass() {
        return this.categories.map(cat => ({ ...cat, className: cat.selected ? 'category-option selected' : 'category-option' }));
    }

    get locationsWithClass() {
        return this.locations.map(loc => ({
            ...loc,
            className: loc.selected ? 'location-btn selected' : 'location-btn'
        }));
    }

    get hasAnyFilter() {
        const s = this.selectedFilters;
        return (
            (s.categories && s.categories.length > 0) ||
            (s.funding && ((s.funding.stages && s.funding.stages.length > 0) ||
                (s.funding.inputs && Object.keys(s.funding.inputs).length > 0))) ||
            (s.technologies && s.technologies.length > 0) ||
            (s.company && Object.keys(s.company).length > 0) ||
            (s.people && Object.keys(s.people).length > 0) ||
            s.owner
        );
    }

    get fundingOptionsWithClass() {
        return this.fundingOptions.map(f => ({ ...f, className: f.selected ? 'funding-btn active' : 'funding-btn' }));
    }

    get techOptionsWithClass() {
        return this.techOptions.map(f => ({ ...f, className: f.selected ? 'technology-btn active' : 'technology-btn' }));
    }

    get ownerOptionsWithClass() {
        return this.ownerOptions.map(o => ({
            ...o,
            className: this.selectedOwner.includes(o.value)
                ? 'owner-btn active'
                : 'owner-btn'
        }));
    }

    handleCategorySelect(event) {
        const id = parseInt(event.currentTarget.dataset.id);
        this.categories = this.categories.map(cat => cat.id === id ? { ...cat, selected: !cat.selected } : cat);
        this.updateSelectedFilters();
    }

    handleFundingSelect(event) {
        const id = parseInt(event.currentTarget.dataset.id);
        this.fundingOptions = this.fundingOptions.map(fund => fund.id === id ? { ...fund, selected: !fund.selected } : fund);
        this.updateSelectedFilters();
    }

    handleFundingInput(event) {
        const field = event.target.dataset.field;
        const value = event.target.type === 'range'
            ? parseInt(event.target.value, 10)
            : event.target.value;

        if (!this.fundingInputs) {
            this.fundingInputs = {};
        }

        this.fundingInputs = {
            ...this.fundingInputs,
            [field]: value
        };

        this.updateSelectedFilters();
    }

    handleTechnologySelect(event) {
        const id = parseInt(event.currentTarget.dataset.id);
        this.techOptions = this.techOptions.map(f => f.id === id ? { ...f, selected: !f.selected } : f);
        this.updateSelectedFilters();
    }

    updateSelectedFilters() {
        let cleanedCompany = { ...this.companyInputs };

        if (!cleanedCompany.name || cleanedCompany.name.trim() === '') {
            delete cleanedCompany.name;
        }

        if (Object.keys(cleanedCompany).length === 0) {
            cleanedCompany = null;
        }

        this.selectedFilters = {
            categories: this.categories.filter(c => c.selected).map(c => c.label),
            funding: {
                stages: this.fundingOptions.filter(f => f.selected).map(f => f.label),
                inputs: this.fundingInputs || {}
            },
            technologies: this.techOptions.filter(t => t.selected).map(t => t.label),
            company: cleanedCompany,
            people: this.peopleInputs || {},
            owner: this.selectedOwner,
            date: this.dateFilter
        };
        const filterchange = new CustomEvent('filterchange', {
            detail: this.selectedFilters
        });
        this.dispatchEvent(filterchange);
        console.log('Current Filters: ', JSON.stringify(this.selectedFilters));
    }

    handleCompanyInput(event) {
        const field = event.target.dataset.field;
        const value = event.target.value;

        this.companyInputs = {
            ...this.companyInputs,
            [field]: value
        };

        this.selectedFilters = {
            ...this.selectedFilters,
            company: this.companyInputs
        };

        this.updateSelectedFilters();
    }

    handleIndustryInput(event) {
        const field = event.target.dataset.field;
        const value = event.target.value;

        this.industryInput = {
            ...this.industryInput,
            [field]: value
        };

        this.selectedFilters = {
            ...this.selectedFilters,
            industry: this.industryInput
        };

        this.updateSelectedFilters();
    }

    handlePeopleInput(event) {
        const field = event.target.dataset.field;
        const value = event.target.value;

        this.peopleInputs = {
            ...this.peopleInputs,
            [field]: value
        };

        this.selectedFilters = {
            ...this.selectedFilters,
            people: this.peopleInputs
        };

        this.updateSelectedFilters();
    }

    handleLocationSelect(event) {
        const name = event.currentTarget.dataset.name;

        this.locations = this.locations.map(loc => {
            if (loc.name === name) {
                return { ...loc, selected: !loc.selected };
            }
            return loc;
        });

        const selectedNames = this.locations.filter(l => l.selected).map(l => l.name);

        this.companyInputs = { ...this.companyInputs, locations: selectedNames };

        this.updateSelectedFilters();
    }

    clearSelections() {
        this.categories = this.categories.map(cat => ({ ...cat, selected: false }));
        this.fundingOptions = this.fundingOptions.map(f => ({ ...f, selected: false }));
        this.techOptions = this.techOptions.map(f => ({ ...f, selected: false }));
        this.locations = this.locations.map(loc => ({ ...loc, selected: false }));
        this.companyInputs = { name: '' };
        this.peopleInputs = {};
        this.industryInput = {};
        this.selectedOwner = [];
        this.dateFilter = { preset: null, from: null, to: null };
        this.hoveredPillId = null;
        this.activeFilterId = null;
        this.updateSelectedFilters();
    }

    handleMouseOver(event) {
        const id = parseInt(event.currentTarget.dataset.id);
        this.hoveredPillId = id;

        const rect = event.currentTarget.getBoundingClientRect();
        const viewportWidth = window.innerWidth;

        const leftPosition = rect.left + 520 > viewportWidth ? 'auto' : '0%';
        const rightPosition = rect.left + 520 > viewportWidth ? '0' : 'auto';

        this.activeFilterId = id;

        this.filters = this.filters.map(f => ({
            ...f,
            showCard: f.id === id,
            cardPositionStyle:
                f.id === id ? `left:${leftPosition}; right:${rightPosition};` : f.cardPositionStyle
        }));
    }

    handleMouseOut(event) {
        const id = parseInt(event.currentTarget.dataset.id);

        setTimeout(() => {
            if (this.activeFilterId === id) {
                const stillInside = this.template.querySelector(
                    `.hover-card[data-id="${id}"]:hover,
                    .pill-wrapper[data-id="${id}"]:hover`
                );

                if (!stillInside) {
                    this.activeFilterId = null;
                    this.filters = this.filters.map(f =>
                        ({ ...f, showCard: f.id === id ? false : f.showCard })
                    );
                }
            }
        }, 200);
    }

    stopPropagation(event) {
        event.stopPropagation();
    }

    // Getters for date button active classes
    get todayClass() {
        return this.dateFilter.type === 'TODAY' ? 'active' : '';
    }
    get yesterdayClass() {
        return this.dateFilter.type === 'YESTERDAY' ? 'active' : '';
    }
    get tomorrowClass() {
        return this.dateFilter.type === 'TOMORROW' ? 'active' : '';
    }
    get lastWeekClass() {
        return this.dateFilter.type === 'LAST_WEEK' ? 'active' : '';
    }
    get thisMonthClass() {
        return this.dateFilter.type === 'THIS_MONTH' ? 'active' : '';
    }
    get lastMonthClass() {
        return this.dateFilter.type === 'LAST_MONTH' ? 'active' : '';
    }
    get thisYearClass() {
        return this.dateFilter.type === 'THIS_YEAR' ? 'active' : '';
    }
    get lastYearClass() {
        return this.dateFilter.type === 'LAST_YEAR' ? 'active' : '';
    }

    // ====================================================
    isFilterActive(filter) {
        switch (true) {

            case filter.isIndustry:
                return this.categories.some(c => c.selected);

            case filter.isRevenue:
                return this.fundingOptions.some(f => f.selected) ||
                       (this.fundingInputs && Object.keys(this.fundingInputs).length > 0);

            case filter.isTechnology:
                return this.techOptions.some(t => t.selected);

            case filter.isCompany:
                return this.companyInputs &&
                       Object.values(this.companyInputs).some(v => v && v !== '');

            case filter.isPeople:
                return this.peopleInputs &&
                       Object.values(this.peopleInputs).some(v => v && v !== '');

            case filter.isOwner:
                return this.selectedOwner.length > 0;

            case filter.isDate:
                return this.dateFilter.type !== null &&
                       (this.dateFilter.from || this.dateFilter.to);

            default:
                return false;
        }
    }

    get filtersWithClass() {
        return this.filters.map(f => {
            const isActive = this.isFilterActive(f);

            return {
                ...f,
                pillClass: `pill ${isActive ? 'active-pill' : ''}`
            };
        });
    }
}