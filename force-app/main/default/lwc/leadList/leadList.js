import { LightningElement, track, wire } from 'lwc';
// import getLeads from '@salesforce/apex/LeadController.getLeads';
// import getLeadCount from '@salesforce/apex/LeadController.getLeadCount';
// import getIndustryOptions from '@salesforce/apex/LeadController.getIndustryOptions';
// import runLeadQueue from '@salesforce/apex/LeadController.runLeadQueue';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

const PAGE_SIZE = 5000;

export default class LeadList extends LightningElement {
    // Tracked properties
    @track leads = [];
    @track loading = false;
    @track allLoaded = false;
    @track isLoading = false;
    @track industry = '';
    @track contactedStatus = '';
    @track industryOptions = [];
    @track selectedLeadIds = [];
    @track isExecuting = false;
    @track showConfirmationModal = false;
    @track leadsToProcess = [];

    // Other properties
    totalRecords = 0;
    offset = 0;

    // Options for comboboxes
    contactedOptions = [
        { label: 'Not Contacted', value: 'Not Contacted' },
        { label: 'First Contacted', value: 'First Contacted' },
        { label: 'Second Contacted', value: 'Second Contacted' },
        { label: 'Third Contacted', value: 'Third Contacted' }
    ];

    // Datatable columns
    columns = [
        {
            label: 'Name',
            fieldName: 'NameUrl',
            type: 'url',
            typeAttributes: {
                label: { fieldName: 'Name' },
                target: '_blank'
            }
        },
        {
            label: 'Company',
            fieldName: 'Company',
            type: 'text'
        },
        {
            label: 'Email',
            fieldName: 'Email',
            type: 'email'
        },
        {
            label: 'Industry',
            fieldName: 'Industry',
            type: 'text'
        },
        {
            label: 'Status',
            fieldName: 'Status',
            type: 'text'
        },
        {
            label: 'Contact Status',
            fieldName: 'Contacted__c',
            type: 'text',
            cellAttributes: {
                class: {
                    fieldName: 'contactedClass'
                }
            }
        }
    ];

    connectedCallback() {
        this.contactedStatus = 'Not Contacted';
        this.fetchIndustryOptions();
        this.initLoad();
    }

    async fetchIndustryOptions() {
        try {
            const options = await getIndustryOptions();
            this.industryOptions = [
                { label: 'All Industries', value: '' },
                ...options.map(i => ({ label: i, value: i }))
            ];
        } catch (error) {
            this.showError('Error loading industries', error);
        }
    }

    async initLoad() {
        this.isLoading = true;
        this.offset = 0;
        this.leads = [];
        this.selectedLeadIds = [];
        this.allLoaded = false;
        try {
            await this.fetchTotalCount();
            await this.loadLeads();
        } catch (error) {
            this.showError('Error loading data', error);
        } finally {
            this.isLoading = false;
        }
    }

    async fetchTotalCount() {
        try {
            this.totalRecords = await getLeadCount({
                industryFilter: this.industry,
                contactedFilter: this.contactedStatus
            });
        } catch (error) {
            this.showError('Error loading lead count', error);
        }
    }

    async loadLeads() {
        if (this.loading || this.allLoaded) return;

        this.loading = true;
        try {
            const newLeads = await getLeads({
                pageSize: PAGE_SIZE,
                offset: this.offset,
                industryFilter: this.industry,
                contactedFilter: this.contactedStatus
            });

            this.leads = [...this.leads, ...newLeads.map(lead => ({
                ...lead,
                NameUrl: '/lightning/r/Lead/' + lead.Id + '/view',
                Contacted__c: lead.Contacted__c || 'Not Contacted',
                contactedClass: this.getContactedClass(lead.Contacted__c)
            }))];

            this.offset += PAGE_SIZE;
            this.allLoaded = this.leads.length >= this.totalRecords;
        } catch (error) {
            this.showError('Error loading leads', error);
        } finally {
            this.loading = false;
        }
    }

    getContactedClass(contactedStatus) {
        if (!contactedStatus || contactedStatus === 'Not Contacted') {
            return 'slds-text-color_error';
        } else if (contactedStatus === 'First Contacted') {
            return 'slds-text-color_success';
        } else if (contactedStatus === 'Second Contacted') {
            return 'slds-text-color_success';
        } else if (contactedStatus === 'Third Contacted') {
            return 'slds-text-color_warning';
        }
        return '';
    }

    handleScroll(event) {
        const buffer = 5;
        const { scrollTop, scrollHeight, clientHeight } = event.target;
        if (scrollTop + clientHeight >= scrollHeight - buffer) {
            this.loadLeads();
        }
    }

    handleSearchChange(event) {
        const field = event.target.name;
        if (field === 'industryFilter') {
            this.industry = event.detail.value;
        } else if (field === 'contactedFilter') {
            this.contactedStatus = event.detail.value;
        }
        this.initLoad();
    }

    handleRowSelection(event) {
        this.selectedLeadIds = event.detail.selectedRows.map(row => row.Id);
    }

    get isSendDisabled() {
        return (
            this.selectedLeadIds.length === 0 ||
            this.isExecuting ||
            this.leads
                .filter(lead => this.selectedLeadIds.includes(lead.Id))
                .some(lead => lead.Contacted__c === 'Not Interested')
        );
    }

    async handleSendEmail() {
        if (this.isExecuting) return;

        // Check if any selected leads are Third Contacted
        const thirdContactedLeads = this.leads.filter(lead => 
            this.selectedLeadIds.includes(lead.Id) && 
            lead.Contacted__c === 'Third Contacted'
        );

        if (thirdContactedLeads.length > 0) {
            // Show confirmation modal
            this.leadsToProcess = this.selectedLeadIds;
            this.showConfirmationModal = true;
        } else {
            // Proceed with normal email sending
            await this.processEmailSending(this.selectedLeadIds);
        }
    }

    handleModalCancel() {
        this.showConfirmationModal = false;
        this.leadsToProcess = [];
    }

    async handleModalConfirm() {
        this.showConfirmationModal = false;
        await this.processEmailSending(this.leadsToProcess, true);
        this.leadsToProcess = [];
    }

    async processEmailSending(leadIds, markAsNotInterested = false) {
        this.isExecuting = true;
        try {
            if (leadIds.length === 0) {
                this.showToast('Error', 'Please select at least one lead', 'error');
                return;
            }

            const result = await runLeadQueue({ 
                leadIds: leadIds,
                markAsNotInterested: markAsNotInterested
            });

            if (result) {
                this.showToast('Success', result, 'success');
            } else {
                this.showToast('Error', 'Failed to start email job', 'error');
            }

            await this.initLoad(); // Refresh data
        } catch (error) {
            let errorMessage = 'Unknown error occurred';
            if (error.body && error.body.message) {
                errorMessage = error.body.message;
            } else if (error.message) {
                errorMessage = error.message;
            }
            this.showToast('Error', errorMessage, 'error');
            console.error('Batch execution error:', error);
        } finally {
            this.isExecuting = false;
        }
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({
            title,
            message,
            variant
        }));
    }

    showError(title, error) {
        let message = 'Unknown error occurred';
        if (error.body) {
            message = error.body.message || JSON.stringify(error.body);
        } else if (error.message) {
            message = error.message;
        }
        this.showToast(title, message, 'error');
        console.error(title, error);
    }
}