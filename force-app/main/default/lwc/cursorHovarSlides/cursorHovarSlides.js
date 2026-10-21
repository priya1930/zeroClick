import { LightningElement,api, track } from 'lwc';

export default class test extends LightningElement {
    @track isLoading = true;
    @track error = false;
    @track companyData;
    @track tags = [];
    @track stats = [];
    @track websiteNavItems = [];
    @api openSlider;

    // connectedCallback() {
    //     this.loadCompanyData();
    // }


    // loadCompanyData() {
    //     try {
    //         setTimeout(() => {
    //             this.companyData = {
    //                 logoInitial: 'AC',
    //                 name: 'Acme Corporation',
    //                 location: 'London, UK',
    //                 description: 'Acme Corporation is a leading company in innovative solutions across multiple industries.',
    //                 notification: 'New update available!',
    //                 brandName: 'AcmeBrand',
    //                 ctaPrimary: 'Sign Up',
    //                 ctaSecondary: 'Learn More',
    //                 heroLabel: 'Featured',
    //                 heroTitle: 'Innovating the Future',
    //                 heroDescription: 'Our solutions help businesses grow and succeed in a digital world.',
    //                 promoTitle: 'Special Offer',
    //                 promoSubtitle: 'Limited Time',
    //                 promoBrand: 'Acme Promo'
    //             };

    //             this.tags = ['Technology', 'Innovation', 'UK Market'];
    //             this.stats = [
    //                 { label: 'Employees', value: '500+' },
    //                 { label: 'Revenue', value: '£50M' },
    //                 { label: 'Offices', value: '10' }
    //             ];
    //             this.websiteNavItems = ['Home', 'About', 'Products', 'Contact'];

    //             this.isLoading = false;
    //         }, 1500);
    //     } catch (err) {
    //         this.error = true;
    //         this.isLoading = false;
    //         console.error('Error loading company data:', err);
    //     }
    // }
     @api
    set company(value) {
        if (value) {
            this.isLoading = true;
            this.companyData = {
                logoInitial: value.Company ? value.Company.substring(0, 2).toUpperCase() : 'NA',
                name: value.Company,
                location: value.Country,
                description: `Company ${value.Company} is currently in ${value.Status} stage.`,
            };

            // Dummy dynamic tags and stats for example
            this.tags = [value.Country, value.Status, 'Salesforce'];
            this.stats = [
                { label: 'Owner', value: value.OwnerName || 'N/A' },
                { label: 'Status', value: value.Status || 'N/A' },
                { label: 'Created', value: value.CreatedDate || 'N/A' }
            ];
            this.websiteNavItems = ['Overview', 'Details', 'Contacts', 'Leads'];

            setTimeout(() => {
                this.isLoading = false;
            }, 120);
        }
    }

    get company() {
        return this.companyData;
    }


    // Event Handlers
    handleBackClick() {
         setTimeout(()=>{
         const backEvent = new CustomEvent('close');
         this.dispatchEvent(backEvent);
         },300)
    }

    handleAddToList() {
        // Add to list logic
        console.log('Add to list clicked');
    }

    handleGlobeClick() {
        // Open company website logic
        console.log('Globe clicked - visit website');
    }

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