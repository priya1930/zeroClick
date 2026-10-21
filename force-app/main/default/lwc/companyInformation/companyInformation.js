import { LightningElement, api, track } from 'lwc';

export default class test extends LightningElement {
    @track isLoading = true;
    @track error = false;
    @track companyData;
    @track tags = [];
    @track stats = [];
    @track websiteNavItems = [];
    @api openSlider;

    @api
    set company(value) {
        if (value) {
            this.isLoading = true;
            this.companyData = {
                logoInitial: value.Company ? value.Company.substring(0, 2).toUpperCase() : 'NA',
                name: value.Company,
                industry: value.Industry,
                state: value.State__c,
                address: value.Address,
                employees: value.NumberOfEmployees,
                workforceSize: value.Workforce_Size__c,
                productInterest: value.ProductInterest__c,
                annualRevenue: value.AnnualRevenue,
                // technology: value.Technology__c,
                technology: value.Technology__c
                    ? value.Technology__c.replace(/;/g, ', ')
                    : '',

                website: value.Website,
                description: value.Description
            };

            

            this.tags = value.Technology__c 
             ? value.Technology__c.split(';').map(item => item.trim()) 
             : [];

            setTimeout(() => {
                this.isLoading = false;
            }, 120);
        }  
    }


    get company() {
        return this.companyData;
    }

    get hasWebsite() {
    return this.companyData?.website && this.companyData.website.trim() !== '';
     }


    // Event Handlers
    handleBackClick() {
        setTimeout(() => {
            const backEvent = new CustomEvent('close');
            this.dispatchEvent(backEvent);
        }, 300)
    }

    handleAddToList() {
        // Add to list logic
        console.log('Add to list clicked');
    }

    // handleGlobeClick() {
    //     if (this.companyData?.website) {
    //         window.open(this.companyData.website, '_blank', 'noopener,noreferrer');
    //     }
    // }

    handleMessageClick() {
        // Messaging logic
        console.log('Message clicked');
    }

    handleCloseNotification() {
        // Close notification bar
        if (this.companyData) {
            this.companyData.notification = null;
        }
    }
}