import { LightningElement, api, track } from 'lwc';
import getLeadImportData from '@salesforce/apex/LeadController.getLeadData';
import { subscribe, unsubscribe, onError } from 'lightning/empApi';
//import getLeadImportData from '@salesforce/apex/LeadController.getLeadImportData';
// import zeroClickButtonsPermissions from '@salesforce/customPermission/Export_Import_CSV';
import getButtonAccess from '@salesforce/apex/ButtonAccessController.getButtonAccess';
import deleteLeads from '@salesforce/apex/LeadController.deleteLeads';
import startExportBatch from '@salesforce/apex/LeadController.startExportBatch';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { NavigationMixin } from 'lightning/navigation';

export default class ExportCsv extends NavigationMixin(LightningElement) {

    @api fieldSetName;
    @api filtersData;
    @api columns;
    @api selectedRowId;
    showConsent = false;
    @api allSelectedIds
    showConvertUI = false;
    showExportAllConfirm = false;
    totalRecordCount = 0;
    offset = 0;
    batchSize = 20;
    subscription = {};
    @track exportInProgress = false;
    @track showDownloadModal = false;
    downloadUrl;
    downloadFileName;
    @track showConfirmModal = false;
    //convertedStatus = 'Qualified';
    @track buttonAccess = {
        canCreate: false,
        canEdit: false,
        canDelete: false
    };
    // get canExport() {
    //     return zeroClickButtonsPermissions;
    // }
    get canShowAnyButton() {
        return (
            this.buttonAccess.canCreate ||
            this.buttonAccess.canEdit ||
            this.buttonAccess.canDelete
        );
    }
    handleMenuSelect(event) {
        const action = event.detail.value;

        switch (action) {
            case 'new':
                this.handleNew();
                break;

            case 'edit':
                this.handleEdit();
                break;

            case 'delete':
                this.handleDelete();
                break;

            case 'export':
                this.openConsentModal();
                break;

            // case 'convert':
            //     this.showConvertUI = true;
            //     break;
            case 'convert':
                console.log('========== CONVERT CLICKED ==========');
                console.log('Selected Lead IDs:', this.allSelectedIds);

                if (!this.allSelectedIds || this.allSelectedIds.length === 0) {
                    this.showToast(
                        'Error',
                        'Please select a Lead to convert.',
                        'error'
                    );
                    return;
                }

                if (this.allSelectedIds.length > 1) {
                    this.showToast(
                        'Error',
                        'Please select only one Lead to convert at a time.',
                        'error'
                    );
                    return;
                }

                const leadId = this.allSelectedIds[0];

                console.log('Lead ID being sent to wizard:', leadId);

                const wizard = this.template.querySelector(
                    'c-lead-conversion-wizard'
                );

                console.log('Wizard component:', wizard);

                if (!wizard) {
                    console.error('LeadConversionWizard component not found');
                    return;
                }

                wizard.open(leadId);

                break;

            default:
                console.warn('Unknown action:', action);
        }
    }


    get hasSelection() {
        console.log("selectedId AD", this.allSelectedIds);
        return this.allSelectedIds && this.allSelectedIds.length > 0;
    }

    connectedCallback() {
        console.log('connected callback called ');
        this.loadButtonAccess();
        this.subscribeToExportEvent();
    }
    subscribeToExportEvent() {
        subscribe('/event/Lead_Export_Complete__e', -1, (message) => {
            const payload = message.data.payload;

            // ignore events fired by other users' exports
            if (payload.User_Id__c !== USER_ID) {
                return;
            }

            this.downloadUrl = '/sfc/servlet.shepherd/version/download/' + payload.ContentVersion_Id__c;
            this.downloadFileName = payload.File_Name__c;
            this.exportInProgress = false;
            this.showDownloadModal = true;
        })
        .then((response) => {
            this.subscription = response;
            console.log('Subscribed to export event');
        })
        .catch((error) => {
            console.error('Subscribe failed', error);
        });

        onError((error) => {
            console.error('EMP API error', error);
        });
    }
    
    disconnectedCallback() {
        unsubscribe(this.subscription, () => {
            console.log('Unsubscribed from export event');
        });
    }

    async loadButtonAccess() {
        try {
            console.log('load button access called entered in try');
            const result = await getButtonAccess();
            this.buttonAccess = result;
            console.log('load button access' + this.buttonAccess);
        } catch (error) {
            console.error('Button access error', error);
        }
    }

    // ----------------------------
    // Modal handlers
    // ----------------------------
    openConsentModal() {
        this.showConsent = true;
    }

    closeConsentModal() {
        this.showConsent = false;
        this.resetSelectionAndRefresh();
    }

    // async confirmExport() {
    //     this.showConsent = false;
    //     await this.downloadCSV();
    // }
    async confirmExport() {
        this.showConsent = false;

        try {
            const rows = await this.fetchRows();
            this.totalRecordCount = rows.length;

            if (this.totalRecordCount === 0) {
                this.showToast('Info', 'No records available to export', 'info');
                return;
            }

            this.showExportAllConfirm = true;

        } catch (error) {
            this.showToast('Error', 'Unable to fetch records', 'error');
        }
    }


    //new added
    async fetchRows() {
        const filtersJSON = this.filtersData
            ? JSON.stringify(this.filtersData)
            : null;

        console.log("fieldSetName 136 AD", this.fieldSetName);
        // return await getLeadImportData({
        //     fieldSetName: this.fieldSetName,
        //     filtersJSON
        // });

        console.log("142 offset AD", this.offset, "batch size AD", this.batchSize);

        return await getLeadImportData({
            fieldSetName: this.fieldSetName,
            offsetSize: this.offset,
            limitSize: this.batchSize,
            filtersJSON
        });
    }

    cancelExportAll() {
        this.showExportAllConfirm = false;
    }


    // async confirmExportAll() {
    //     this.showExportAllConfirm = false;
    //     await this.downloadCSV();
    // }
    // async confirmExportAll() {
    //     this.showExportAllConfirm = false;

    //     try {
    //         const filtersJSON = this.filtersData ? JSON.stringify(this.filtersData) : null;

    //         await startExportBatch({
    //             fieldSetName: this.fieldSetName,
    //             filtersJSON
    //         });

    //         this.showToast(
    //             'Success',
    //             'Export started. You will see the file in Files shortly.',
    //             'success'
    //         );

    //     } catch (error) {
    //         this.showToast('Error', 'Export failed to start', 'error');
    //     }
    // }
    async confirmExportAll() {
        this.showExportAllConfirm = false;

        try {
            const filtersJSON = this.filtersData ? JSON.stringify(this.filtersData) : null;

            await startExportBatch({
                fieldSetName: this.fieldSetName,
                filtersJSON
            });

            this.exportInProgress = true;

            this.showToast(
                'Export started',
                'Processing your records. The download will appear when it is ready.',
                'info'
            );

        } catch (error) {
            this.exportInProgress = false;
            this.showToast('Error', 'Export failed to start', 'error');
        }
    }

    closeDownloadModal() {
        this.showDownloadModal = false;
        this.downloadUrl = null;
        this.resetSelectionAndRefresh();
    }

    // ----------------------------
    // CSV download logic
    // ----------------------------
    async downloadCSV() {
        try {
            const filtersJSON = this.filtersData
                ? JSON.stringify(this.filtersData)
                : null;

            // const rows = await getLeadImportData({
            //     fieldSetName: this.fieldSetName,
            //     filtersJSON
            // });

            const rows = await this.fetchRows();
            console.log("checking rows AD", rows);


            if (!rows || rows.length === 0) {
                console.error('No data received from Apex');
                return;
            }

            if (!this.columns || this.columns.length === 0) {
                console.error('No columns provided');
                return;
            }

            const csvContent = this.generateCsv(this.columns, rows);
            console.log("csvContent AD ", csvContent);
            this.triggerDownload(csvContent, 'LeadData.csv');

        } catch (error) {
            console.error('Error exporting CSV:', error);
        }
    }

    // create new lead record
    handleNew() {
        this.resetSelectionAndRefresh();
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: {
                objectApiName: 'Lead',
                actionName: 'new'
            }
        });
    }

    // Edit lead record 
    handleEdit() {
        if (!this.allSelectedIds || this.allSelectedIds.length === 0) {
            console.log('this.allSelectedIds.length::: 87 ', this.allSelectedIds.length);
            this.showToast(
                'Error',
                'Please select atleast 1 record to edit',
                'error'
            );
            return;
        }

        // More than one selection
        if (this.allSelectedIds.length > 1) {
            console.log('this.allSelectedIds.length::: 98 ', this.allSelectedIds.length);
            console.log('this.allSelectedIds.::: 100 ', this.allSelectedIds);
            this.showToast(
                'Error',
                'Please select only 1 record. Multiple records cannot be edited at the same time.',
                'error'
            );
            return;
        }
        console.log('this.allSelectedIds.length:: 106 going to edit ::   ', this.allSelectedIds.length);
        console.log('@api allSelectedIds;  ', this.allSelectedIds);
        const recordId = this.allSelectedIds[0];
        this.resetSelectionAndRefresh();

        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId: recordId,
                actionName: 'edit'
            }
        });
    }


    get selectedCount() {
        return this.allSelectedIds ? this.allSelectedIds.length : 0;
    }

    handleDelete() {
        if (!this.allSelectedIds || this.allSelectedIds.length === 0) {
            this.showToast('Error', 'No records selected', 'error');
            return;
        }

        // Open confirmation modal
        this.showConfirmModal = true;
    }

    handleCancel() {
        this.showConfirmModal = false;
        this.resetSelectionAndRefresh();

    }

    handleConfirmDelete() {
        this.showConfirmModal = false;

        deleteLeads({ deletedIds: this.allSelectedIds })
            .then(() => {
                this.showToast(
                    'Success',
                    'Selected records deleted successfully',
                    'success'
                );
                // this.dispatchEvent(new CustomEvent('refresh'));
                this.resetSelectionAndRefresh();

            })
            .catch(error => {
                this.showToast(
                    'Error',
                    error.body?.message || 'Error deleting records',
                    'error'
                );
            });
    }


    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({
                title,
                message,
                variant
            })
        );
    }

    //new button for export selected leads
    async exportSelectedRecords() {
        this.showConsent = false;
        console.log("outside try block entry AD 327 ");
        try {
            console.log("try block entered AD 328 ");
            if (!this.allSelectedIds || this.allSelectedIds.length === 0) {
                this.showToast('Error', 'Please select at least one record to export', 'error');
                return;
            }
            console.log("code entered to line 335");
            const rows = await this.fetchRows();
            console.log("rows AD 335 ", rows);
            const selectedRows = rows.filter(
                row => this.allSelectedIds.includes(row.Id)
            );
            console.log("selectedRows AD 339 ", selectedRows);
            console.log("allSelectedIds AD 340 ", this.allSelectedIds);

            const csvContent = this.generateCsv(this.columns, selectedRows);
            this.triggerDownload(csvContent, 'Selected_Leads.csv');
            console.log("csvContent AD 344 ", csvContent);
        } catch (error) {

            this.showToast('Error', 'Export failed', 'error');
        }
    }



    // ----------------------------
    // Generate CSV logic
    // ----------------------------
    generateCsv(columns, rows) {
        const headers = columns.map(col => col.label);

        const csvRows = rows.map(row =>
            columns.map(col => {
                const fieldName = col.fieldName || col.apiName;
                let val = row[fieldName] ?? '';
                val = String(val).replace(/"/g, '""');
                return `"${val}"`;
            }).join(',')
        );

        return [headers.join(','), ...csvRows].join('\n');
    }

    // ----------------------------
    // Trigger download logic
    // ----------------------------
    triggerDownload(content, fileName) {
        const blob = new Blob([content]);
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.style.display = 'none';

        this.template.appendChild(a);
        a.click();
        this.template.removeChild(a);

        URL.revokeObjectURL(url);
    }

    // Refresh apex logic 

    resetSelectionAndRefresh() {
        this.allSelectedIds = [];
        this.dispatchEvent(new CustomEvent('clearselection'));
        this.dispatchEvent(new CustomEvent('refresh'));
    }






    // styling action dropdown btn
    @track isOpen = false;

    buttonAccess = {
        canCreate: true,
        canEdit: true,
        canDelete: true
    };

    toggleDropdown() {
        this.isOpen = !this.isOpen;
    }

    handleClick(event) {
        const value = event.currentTarget.dataset.value;
        this.isOpen = false;

        // mimic lightning-button-menu behavior
        this.dispatchEvent(new CustomEvent('select', {
            detail: { value }
        }));
    }

    handleDropdownClick(event) {
        const value = event.currentTarget.dataset.value;
        this.isOpen = false;
        this.handleMenuSelect({ detail: { value } });
    }

    handleDropdownFocusOut(event) {
        const container = this.template.querySelector('.dropdown-container');
        if (!container.contains(event.relatedTarget)) {
            this.isOpen = false;
        }
    }
}