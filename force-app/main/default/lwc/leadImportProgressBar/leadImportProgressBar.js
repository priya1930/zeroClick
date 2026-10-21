import { LightningElement, wire } from 'lwc';
import getApexJobData from '@salesforce/apex/CSVImportController.getApexJobData';
import { refreshApex } from '@salesforce/apex';
export default class LeadImportProgressBar extends LightningElement {
        data;
    wiredResult;
    refreshInterval;
    pollingStarted = false;

    columns = [
        { label: 'Job Id', fieldName: 'Id' },
        { label: 'Status', fieldName: 'Status' },
        {
            label: 'Progress',
            fieldName: 'progress',
            type: 'percent',
            cellAttributes: {
                class: { fieldName: 'progressClass' }
            }
        }
    ];

    @wire(getApexJobData)
    wiredJobs(result) {
        this.wiredResult = result;

        if (result.data) {
            this.data = result.data.map(job => {
                const progress = job.TotalJobItems
                    ? job.JobItemsProcessed / job.TotalJobItems
                    : 0;

                return {
                    ...job,
                    progress,
                    progressClass: this.getProgressClass(job.Status)
                };
            });

            // ✅ START polling ONLY ONCE, AFTER first data load
            if (!this.pollingStarted) {
                this.startPolling();
            }

            // 🛑 STOP polling when job finishes
            const hasRunningJob = this.data.some(
                j => j.Status === 'Queued' || j.Status === 'Processing'
            );

            if (!hasRunningJob) {
                this.stopPolling();
            }
        }
    }

    startPolling() {
        this.pollingStarted = true;
        this.refreshInterval = setInterval(() => {
            refreshApex(this.wiredResult);
        }, 3000); // refresh every 3s
    }

    stopPolling() {
        if (this.refreshInterval) {
            clearInterval(this.refreshInterval);
            this.refreshInterval = null;
        }
    }

    disconnectedCallback() {
        this.stopPolling();
    }

    getProgressClass(status) {
        switch (status) {
            case 'Completed':
                return 'progress-success';
            case 'Failed':
            case 'Aborted':
                return 'progress-error';
            case 'Processing':
                return 'progress-warning';
            default:
                return 'progress-info';
        }
    }
}