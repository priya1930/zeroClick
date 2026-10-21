import { LightningElement, track } from 'lwc';
import importCSV from '@salesforce/apex/CSVImportController.importCSV';
import zeroClickButtonsPermissions from '@salesforce/customPermission/Export_Import_CSV';
import getBatchStatus from '@salesforce/apex/CSVImportController.getBatchStatus';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class ImportCSVfile extends LightningElement {
    // failed and inserted records
        batchJobId;
        batchStatus;
        successCount = 0;
        failedCount = 0;
        pollingId;
  // failed and inserted records

//   progress bar
    @track batchJobs = []; 
    pollingInterval;
  
    @track columns;
    @track tableData;
    @track isEditModalOpen = false;
    @track editRecordFields = [];
    @track showSampleTooltip = false;
    @track isInitialLoading = true;

    // sample excel tooltip data (constructed in JS as you requested)
    @track excelColumns = ['FirstName', 'LastName', 'Email', 'Phone'];
    @track excelSampleData = [
        { id: 1, values: ['John', 'Doe', 'john@example.com', '9876543210'] },
        { id: 2, values: ['Jane', 'Doe', 'jane@example.com', '9876500000'] }
    ];
    get canExport() {
        return zeroClickButtonsPermissions;
    }

    // file parsing state
    fileContent;
    fileName;
    headers = [];
    editRowId;
    fullData = [];   // stores all 10k parsed rows
    pageSize = 5;  // render only 200 at a time
    currentPage = 1;


    connectedCallback() {
        console.log('[ImportCSVfile] connectedCallback — component initialized');
        setTimeout(()=> {
            this.isInitialLoading = false;
        }, 1500);
    }


    get totalPages() {
        return Math.ceil(this.fullData.length / this.pageSize);
    }
    get isPrevDisabled() {
        return this.currentPage === 1;
    }
    get isNextDisabled() {
        return this.currentPage >= this.totalPages;
    }
    loadNextPage() {
        if (this.currentPage < this.totalPages) {
            this.currentPage++;
            this.loadPage();
        }
    }

    loadPrevPage() {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.loadPage();
        }
    }

    loadPage() {
        const start = (this.currentPage - 1) * this.pageSize;
        const end = start + this.pageSize;

        this.tableData = this.fullData.slice(start, end);
        console.log('  this.tableData::292:: ', this.tableData);
    }



    // -------------------------
    // DRAG & DROP HANDLERS
    // -------------------------
    handleDragOver(event) {
        event.preventDefault();
        event.stopPropagation();
        // Visual feedback could be added; here we only log
        console.log('[ImportCSVfile] handleDragOver — drag over detected', event.type);
    }

    handleDragLeave(event) {
        event.preventDefault();
        event.stopPropagation();
        console.log('[ImportCSVfile] handleDragLeave — drag left', event.type);
    }

    handleDrop(event) {
        try {
            event.preventDefault();
            event.stopPropagation();
            console.log('[ImportCSVfile] handleDrop — drop event', event);

            const dt = event.dataTransfer;
            if (!dt || !dt.files || dt.files.length === 0) {
                console.warn('[ImportCSVfile] handleDrop — no files in dataTransfer');
                return;
            }

            const file = dt.files[0];
            console.log('[ImportCSVfile] handleDrop — file detected:', file.name, file);

            if (!file.name.toLowerCase().endsWith('.csv')) {
                console.error('[ImportCSVfile] handleDrop — not a CSV file:', file.name);
                this.showToast('Invalid File', 'Please drop a valid .csv file.', 'error');
                return;
            }

            this.readFile(file);
        } catch (err) {
            console.error('[ImportCSVfile] handleDrop — error', err);
        }
    }
    // progress bar
addBatchJob(jobId) {
    this.batchJobs = [
        ...this.batchJobs,
        {
            jobId: jobId,
             jobData: {},
            progress: 0,
            status: 'Queued',
            style: 'width: 0%',
            stateClass: ''
        }
    ];
console.log('this.batchJobs::::::138::  ',this.batchJobs);
    if (!this.pollingInterval) {
        this.startBatchPollingSLDS();
    }
}
// startBatchPollingSLDS() {
//     this.pollingInterval = setInterval(async () => {
//         let completedCount = 0;

//         for (let job of this.batchJobs) {
//             try {
//                 const result = await getBatchStatus({ jobId: job.jobId });

//                 if (!result) continue;

//                 job.status = result.Status;

//                 if (result.TotalJobItems > 0) {
//                     job.progress = Math.round(
//                         (result.JobItemsProcessed / result.TotalJobItems) * 100
//                     );
//                 }

//                 job.style = `width: ${job.progress}%`;

//                 // Color state
//                 if (result.Status === 'Completed') {
//                     job.stateClass = 'progress-success';
//                     completedCount++;
//                 } else if (result.Status === 'Failed' || result.Status === 'Aborted') {
//                     job.stateClass = 'progress-failed';
//                     completedCount++;
//                 }
//             } catch (e) {
//                 console.error('Batch polling error', e);
//             }
//         }

//         // Stop polling when all jobs complete
//         if (completedCount === this.batchJobs.length) {
//             clearInterval(this.pollingInterval);
//             this.pollingInterval = null;
//         }

//         this.batchJobs = [...this.batchJobs]; // force re-render
//     }, 3000);
// }

startBatchPollingSLDS() {
    this.pollingInterval = setInterval(async () => {
        let completedCount = 0;

        for (let job of this.batchJobs) {
            try {
                const result = await getBatchStatus({ jobId: job.jobId });
                if (!result) continue;

                // 🔥 store entire record
                job.jobData = {
    id: result.Id,
    status: result.Status,
    processed: result.JobItemsProcessed,
    total: result.TotalJobItems,
    errors: result.NumberOfErrors,

    // 👇 FIXED FIELDS
    createdByName: result.CreatedBy ? result.CreatedBy.Name : '',
    createdDate: result.CreatedDate
        ? new Date(result.CreatedDate).toLocaleString()
        : '',

    completedDate: result.CompletedDate
        ? new Date(result.CompletedDate).toLocaleString()
        : '—'
};

                // progress
                if (result.TotalJobItems > 0) {
                    job.progress = Math.round(
                        (result.JobItemsProcessed / result.TotalJobItems) * 100
                    );
                } else {
                    job.progress = 0;
                }

                job.style = `width:${job.progress}%`;

                // state colors
                if (result.Status === 'Completed') {
                    job.stateClass = 'progress-success';
                    completedCount++;
                } else if (result.Status === 'Failed' || result.Status === 'Aborted') {
                    job.stateClass = 'progress-failed';
                    completedCount++;
                } else {
                    job.stateClass = 'progress-running';
                }

            } catch (e) {
                console.error('Batch polling error', e);
            }
        }

        if (completedCount === this.batchJobs.length) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = null;
        }

        this.batchJobs = [...this.batchJobs]; // force re-render
    }, 3000);
}

    // progress bar

    // -------------------------
    // FILE INPUT HANDLER
    // -------------------------
    handleFileChange(event) {
        try {
            console.log('[ImportCSVfile] handleFileChange — input change event', event);
            const file = event.target.files && event.target.files[0];
            if (!file) {
                console.warn('[ImportCSVfile] handleFileChange — no file selected');
                return;
            }
            console.log('[ImportCSVfile] handleFileChange — file selected:', file.name);
            if (!file.name.toLowerCase().endsWith('.csv')) {
                console.error('[ImportCSVfile] handleFileChange — selected file not CSV', file.name);
                this.showToast('Invalid File', 'Please select a .csv file.', 'error');
                return;
            }

            this.readFile(file);
        } catch (err) {
            console.error('[ImportCSVfile] handleFileChange — error', err);
        }
    }

    // Reusable file reader
    readFile(file) {
        try {
            console.log('[ImportCSVfile] readFile — reading file', file.name);
            this.fileName = file.name;
            const reader = new FileReader();

            reader.onloadstart = () => console.log('[ImportCSVfile] readFile — onloadstart');
            reader.onprogress = (e) => console.log('[ImportCSVfile] readFile — progress', e.loaded, '/', e.total);
            reader.onerror = (e) => console.error('[ImportCSVfile] readFile — error', e);
            reader.onload = () => {
                console.log('[ImportCSVfile] readFile — onload complete');
                this.fileContent = reader.result;
                this.parseCSV(reader.result);
            };

            reader.readAsText(file);
        } catch (err) {
            console.error('[ImportCSVfile] readFile — exception', err);
        }
    }


    parseCSV(csv) {
        try {
            console.log('[ImportCSVfile] parseCSV — parsing csv (length bytes):', csv?.length);

            const lines = csv.split(/\r\n|\n/).filter(l => l !== undefined && l !== null);
            if (!lines || lines.length === 0) {
                console.warn('[ImportCSVfile] parseCSV — no lines found in CSV');
                this.showToast('Empty CSV', 'Uploaded CSV appears to be empty.', 'warning');
                return;
            }

            this.headers = lines[0].split(',').map(h => h.trim());
            console.log('[ImportCSVfile] parseCSV — headers:', this.headers);

            const rows = [];
            for (let i = 1; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) {
                    console.log(`[ImportCSVfile] parseCSV — skipping empty line index ${i}`);
                    continue;
                }

                const values = lines[i].split(',');
                const rowObj = {};
                this.headers.forEach((h, index) => {
                    rowObj[h] = (values[index] !== undefined) ? values[index].trim() : '';
                });
                rowObj.id = i;
                rows.push(rowObj);
            }

            this.columns = [
                ...this.headers.map(h => ({
                    label: h,
                    fieldName: h,
                    type: 'text'
                })),
                {
                    type: 'action',
                    typeAttributes: {
                        rowActions: [
                            { label: 'Edit', name: 'edit' },
                            { label: 'Delete', name: 'delete' }
                        ]
                    }
                }
            ];

            this.fullData = rows;   // store all 10k rows
            this.currentPage = 1;

            this.tableData = this.fullData.slice(0, this.pageSize);

            console.log('[ImportCSVfile] parseCSV — tableData created rows:', rows.length);

        } catch (err) {
            console.error('[ImportCSVfile] parseCSV — error', err);
            this.showToast('Error', 'Failed to parse CSV: ' + (err.message || err), 'error');
        }
    }


    // -------------------------
    // ROW ACTIONS & EDITING
    // -------------------------
    handleRowAction(event) {
        try {
            console.log('[ImportCSVfile] handleRowAction — action event', event.detail);
            const action = event.detail.action.name;
            const row = event.detail.row;

            if (action === 'edit') {
                console.log('[ImportCSVfile] handleRowAction — edit row', row.id);
                this.openEditModal(row);
            } else if (action === 'delete') {
                console.log('[ImportCSVfile] handleRowAction — delete row', row.id);
               // this.tableData = this.tableData.filter(r => r.id !== row.id);
                this.fullData  = this.fullData.filter(r => r.id !== row.id);
                 this.refreshTableData();
            }
        } catch (err) {
            console.error('[ImportCSVfile] handleRowAction — error', err);
        }
    }
    refreshTableData() {
    const start = (this.currentPage - 1) * this.pageSize;
    const end   = start + this.pageSize;

    this.tableData = this.fullData.slice(start, end);

    this.totalPages = Math.ceil(this.fullData.length / this.pageSize);

    // If current page is now invalid, go back one page
    if (this.currentPage > this.totalPages && this.totalPages > 0) {
        this.currentPage = this.totalPages;
        this.refreshTableData();
    }
}

    openEditModal(row) {
        console.log('[ImportCSVfile] openEditModal — row', row);
        this.editRowId = row.id;
        this.editRecordFields = this.headers.map(h => ({
            name: h,
            value: row[h] || ''
        }));
        this.isEditModalOpen = true;
    }

    closeEditModal() {
        console.log('[ImportCSVfile] closeEditModal');
        this.isEditModalOpen = false;
    }

    handleFieldChange(event) {
        try {
            const name = event.target.name;
            const value = event.target.value;
            console.log('[ImportCSVfile] handleFieldChange —', name, value);

            this.editRecordFields = this.editRecordFields.map(f =>
                f.name === name ? { ...f, value } : f
            );
        } catch (err) {
            console.error('[ImportCSVfile] handleFieldChange — error', err);
        }
    }

    saveEdit() {
        try {
            console.log('[ImportCSVfile] saveEdit — saving', this.editRowId);
            const updatedRow = { id: this.editRowId };
            this.editRecordFields.forEach(f => {
                updatedRow[f.name] = f.value;
            });

            this.tableData = this.tableData.map(r =>
                r.id === this.editRowId ? updatedRow : r
            );

            this.fullData = this.fullData.map(r =>
                r.id === this.editRowId ? updatedRow : r
            );
            this.closeEditModal();
            console.log('[ImportCSVfile] saveEdit — saved::511:: ', this.tableData);
        } catch (err) {
            console.error('[ImportCSVfile] saveEdit — error', err);
        }
    }
    cleanFullData() {
        // Remove any row where all values match the header names
        this.fullData = this.fullData.filter(row => {
            return !this.headers.every(h => row[h] === h);
        });
    }


async handleImport() {
    try {
          this.cleanFullData();

        // 1️⃣ RUN VALIDATION BEFORE IMPORT
        const errors = this.validateRows();

        if (errors.length > 0) {
            this.showToast(
                'Validation Error',
                errors.join('\n'),
                'error'
            );
            return;
        }

        // 2️⃣ Build CSV
        const csvBody = this.buildCsv();
        console.log('csvBody:541 : ', csvBody);

        // 3️⃣ CALL APEX AND CHECK THE RESULT
        const result = await importCSV({ csvBody });

        console.log('Apex returned:', result);

        if (result.startsWith('ERROR:')) {
            this.showToast(
                'Error',
                result.replace('ERROR: ', ''),
                'error'
            );
            return; // ⛔ stop here — do NOT show success
        }

        // 4️⃣ SUCCESS
        // this.showToast('Import Started', 'We are validating and importing your records...', 'info');
        this.showToast('You can check the status of your record insertion in your email. A notification has been sent.');
        // this.startBatchPolling(result);
        this.addBatchJob(result);
        this.handleBack();

    } catch (error) {
        // Backup path (should rarely fire now)
        this.showToast(
            'Error',
            error.body?.message || error.message,
            'error'
        );
    }
}


startBatchPolling(jobId) {
    this.batchJobId = jobId;

    this.pollingId = setInterval(async () => {
        try {
            const job = await getBatchStatus({ jobId });

            if (!job) return;

            this.batchStatus = job.Status;
            this.successCount = job.JobItemsProcessed - job.NumberOfErrors;
            this.failedCount = job.NumberOfErrors;

            if (job.Status === 'Completed' || job.Status === 'Failed') {
                clearInterval(this.pollingId);

                this.showToast(
                    'Import Finished',
                    // `Inserted: ${this.successCount}, Failed: ${this.failedCount}`,
                    'Done! Status email will arrive shortly. ',
                    job.Status === 'Completed' ? 'success' : 'error'
                );
            }
        } catch (e) {
            clearInterval(this.pollingId);
            console.error('Batch polling error', e);
        }
    }, 3000);
}

    handleOutsideClick() {
        this.showSampleTooltip = false;
    }


    handleInsideClick(event) {
        event.stopPropagation(); // keeps popup open
    }

    buildCsv() {
        try {
            console.log('[ImportCSVfile] buildCsv — building csv from tableData 554', this.fullData);
            let csv = this.headers.join(',') + '\n';
            this.fullData.forEach(r => {
                const line = this.headers.map(h => (r[h] || '')).join(',');
                csv += line + '\n';
            });
            console.log('[ImportCSVfile] buildCsv — length', csv.length);
            console.log('csv::581::: ', csv);
            return csv;
        } catch (err) {
            console.error('[ImportCSVfile] buildCsv — error', err);
            return '';
        }
    }

    // -------------------------
    // TOOLTIP (UI) METHODS
    // -------------------------
    toggleSampleTooltip(event) {
        event.stopPropagation(); // prevent container click
        this.showSampleTooltip = !this.showSampleTooltip;
        if (this.showSampleTooltip) {
            // use setTimeout to wait for DOM update
            setTimeout(() => {
                try {
                    const el = this.template.querySelector('[data-tooltip]');
                    console.log('[ImportCSVfile] toggleSampleTooltip — tooltip element:', el);
                    if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                } catch (err) {
                    console.warn('[ImportCSVfile] toggleSampleTooltip — scrollIntoView error', err);
                }
            }, 50);
        }
    }

    // toggleSampleTooltip() {
    //     try {
    //         console.log('[ImportCSVfile] toggleSampleTooltip — before toggle:', this.showSampleTooltip);
    //         this.showSampleTooltip = !this.showSampleTooltip;
    //         console.log('[ImportCSVfile] toggleSampleTooltip — after toggle:', this.showSampleTooltip);

    //         // When tooltip opens, ensure it's scrolled into view (defensive)
    //         if (this.showSampleTooltip) {
    //             // use setTimeout to wait for DOM update
    //             setTimeout(() => {
    //                 try {
    //                     const el = this.template.querySelector('[data-tooltip]');
    //                     console.log('[ImportCSVfile] toggleSampleTooltip — tooltip element:', el);
    //                     if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    //                 } catch (err) {
    //                     console.warn('[ImportCSVfile] toggleSampleTooltip — scrollIntoView error', err);
    //                 }
    //             }, 50);
    //         }
    //     } catch (err) {
    //         console.error('[ImportCSVfile] toggleSampleTooltip — error', err);
    //     }
    // }

    downloadSampleCSV() {
        try {
            this.showSampleTooltip = false;

            console.log('[ImportCSVfile] downloadSampleCSV — prepare download');

            const rows = [
                this.excelColumns.join(','),
                ...this.excelSampleData.map(r => r.values.join(','))
            ];
            const csv = rows.join('\n');
            console.log('[ImportCSVfile] downloadSampleCSV — csv preview:', csv);

            // LWS SAFE FIX
            const blob = new Blob([csv]); // No MIME type
            const url = URL.createObjectURL(blob);

            const link = document.createElement('a');
            link.href = url;
            link.download = 'SampleCSV.csv';
            document.body.appendChild(link);

            link.click();
            document.body.removeChild(link);

            setTimeout(() => URL.revokeObjectURL(url), 5000);

            console.log('[ImportCSVfile] downloadSampleCSV — finished');
        } catch (err) {
            console.error('[ImportCSVfile] downloadSampleCSV — error', err);
            this.showToast('Download Error', 'Could not download sample CSV', 'error');
        }
    }



    // -------------------------
    // UTILITIES
    // -------------------------
    showToast(title, message, variant = 'info') {
        try {
            console.log('[ImportCSVfile] showToast —', title, message, variant);
            this.dispatchEvent(
                new ShowToastEvent({
                    title,
                    message,
                    variant
                })
            );
        } catch (err) {
            console.error('[ImportCSVfile] showToast — error', err);
        }
    }
    handleBack() {
        this.columns = null;
        this.tableData = null;
        this.fileContent = null;
        this.fileName = null;
        this.headers = [];
        this.showSampleTooltip = false;
    }
    validateRows() {
        let errors = [];
        let rowNumber = 1;

        this.tableData.forEach(row => {
            let rowErrors = [];

            // FirstName cannot be blank
            if (!row.FirstName || row.FirstName.trim() === '') {
                rowErrors.push('FirstName is required.');
            }

            // Email basic validation
            if (row.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.Email)) {
                rowErrors.push('Invalid Email format.');
            }

            // Phone number validation
            // if (row.Phone && !/^\d{10}$/.test(row.Phone)) {
            //     rowErrors.push('Phone must be 10 digits.');
            // }

            if (rowErrors.length) {
                errors.push(`Row ${rowNumber}: ${rowErrors.join(' | ')}`);
            }

            rowNumber++;
        });

        return errors;
    }
    // HIDE AND DISPLAY PAGINATION BUTTONS 
    get showPagination() {
        return this.totalPages >= 1;
    }

}