import { LightningElement, wire } from 'lwc';
import getLoggedInAgentStats from '@salesforce/apex/SalesAgentProfileController.getLoggedInAgentStats';
import getLeadData from '@salesforce/apex/LeadController.getLeadData';

export default class SalesAgentHeader extends LightningElement {
    agent;
    currentTime = '';

 formatTimePlain(timeObj) {
    if (!timeObj) return '';

    let { hours, minutes } = timeObj;

    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;

    return `${hours}:${minutes.toString().padStart(2, '0')} ${ampm}`;
}

    // @wire(getLoggedInAgentStats)
    // wiredAgent({ data, error }) {
    //     if (data) {
      
    //         this.agent = {
    //             ...data,
    //             initials: this.getInitials(data.name),
    //             revenue:  this.formatCurrency(data.revenue),
    //             location: this.cleanLocation(data.location),
    //         };

    //         console.log('this.agent :::', this.agent);
    //         console.log('this.agent :::', data);

    //         this.loadAgentPhoto();
    //     } else if (error) {
    //         console.error(error);
    //     }
    // }
   
 @wire(getLoggedInAgentStats)
 wiredAgent({ data, error }) {
    if (data) {
        console.log('OUTPUT 43: ', data);

        let start = null;
        if (data.startWorkingHours) {
            const dt = data.startWorkingHours;

            const hours = parseInt(dt.substring(11, 13), 10);
            const minutes = parseInt(dt.substring(14, 16), 10);

            start = { hours, minutes };
        }

        let end = null;
        if (data.endingWorkingHours) {
            const ms = Number(data.endingWorkingHours);
            const hours = Math.floor(ms / (1000 * 60 * 60));
            const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));

            end = { hours, minutes };
        }

        this.agent = {
            ...data,
            initials: this.getInitials(data.name),
            revenue: this.formatCurrency(data.revenue),
            location: this.cleanLocation(data.location),

            workingHours: `${this.formatTimePlain(start)} - ${this.formatTimePlain(end)}`
        };

        console.log('Working Hours:', this.agent.workingHours);

        this.loadAgentPhoto();

    } else if (error) {
        console.error(error);
    }
}

    async loadAgentPhoto() {
        try {
            const result = await getLeadData({
                fieldSetName: 'zeroClickDashboardFields',
                offsetSize: 0,
                limitSize: 1,
                filtersJSON: null
            });

            let records = [];
            if (Array.isArray(result)) records = result;
            else if (result?.records) records = result.records;
            else if (result?.data) records = result.data;
            else {
                const arr = Object.values(result || {}).find(v => Array.isArray(v));
                records = Array.isArray(arr) ? arr : [];
            }

            if (records.length > 0 && records[0].Owner?.FullPhotoUrl) {
                this.agent = {
                    ...this.agent,
                    avatar: records[0].Owner.FullPhotoUrl
                };
            }

        } catch (error) {
            console.error('Error loading agent photo:', error);
        }
    }

    // ✅ Removes leading comma
    cleanLocation(location) {
        if (!location) return '';
        return location.replace(/^,\s*/, '');
    }

    getInitials(name) {
        if (!name) return '';
        return name
            .split(' ')
            .map(word => word[0])
            .join('')
            .toUpperCase();
    }

    formatCurrency(value) {
        return value
            ? new Intl.NumberFormat('en-IN', {
                  style: 'currency',
                  currency: 'INR'
              }).format(value)
            : '₹0';
    }

    handleLinkedInClick(event) {
    let url = event.currentTarget.dataset.url;

    if (!url) return;

    if (!url.startsWith('http')) {
        url = 'https://' + url;
    }
     console.log("the url is :: 34",url);

    window.open(url, '_blank', 'noopener,noreferrer');
    }
}





// import { LightningElement, wire } from 'lwc';
// import getLoggedInAgentStats from '@salesforce/apex/SalesAgentProfileController.getLoggedInAgentStats';
// import getLeadData from '@salesforce/apex/LeadController.getLeadData';

// export default class SalesAgentHeader extends LightningElement {
//     agent;
//     currentTime = '';


//      connectedCallback() {
//         this.updateTime();
//         this._timer = setInterval(() => this.updateTime(), 60000);
//     }

//     disconnectedCallback() {
//         clearInterval(this._timer);
//     }

//     updateTime() {
//         const now = new Date();
//         this.currentTime = `${now.getHours().toString().padStart(2, '0')}:${now
//             .getMinutes()
//             .toString()
//             .padStart(2, '0')}`;
//     }

//     @wire(getLoggedInAgentStats)
//     wiredAgent({ data, error }) {
//         if (data) {
//             this.agent = {
//                 ...data,
//                 initials: this.getInitials(data.name),
//                 revenue: this.formatCurrency(data.revenue)
//             };
//             console.log('this.agent ::: 61', this.agent);

//             this.loadAgentPhoto();
//         } else if (error) {
//             console.error(error);
//         }
//     }

//     async loadAgentPhoto() {
//         try {
//             const result = await getLeadData({
//                 fieldSetName: 'zeroClickDashboardFields',
//                 offsetSize: 0,
//                 limitSize: 1,
//                 filtersJSON: null
//             });

//             let records = [];
//             if (Array.isArray(result)) records = result;
//             else if (result?.records) records = result.records;
//             else if (result?.data) records = result.data;
//             else {
//                 const arr = Object.values(result || {}).find(v => Array.isArray(v));
//                 records = Array.isArray(arr) ? arr : [];
//             }

//             if (records.length > 0 && records[0].Owner?.FullPhotoUrl) {
//                 this.agent = {
//                     ...this.agent,
//                     avatar: records[0].Owner.FullPhotoUrl,
//                     // linkedinUrl: records[0].LinkedIn_URL__c 
//                 };
//                 // console.log('Agent photo loaded:', this.agent.avatar);
//                 // console.log('linkedin Url:', this.agent.linkedinUrl);
//             }

//         } catch (error) {
//             console.error('Error loading agent photo:', error);
//         }
//     }

//     getInitials(name) {
//         if (!name) return '';
//         return name
//             .split(' ')
//             .map(word => word[0])
//             .join('')
//             .toUpperCase();
//     }

//     formatCurrency(value) {
//         return value
//             ? new Intl.NumberFormat('en-IN', {
//                 style: 'currency',
//                 currency: 'INR'
//             }).format(value)
//             : '₹0';
//     }

//     handleLinkedInClick(event) {
//     let url = event.currentTarget.dataset.url;

//     if (!url) {
//         console.warn('No LinkedIn URL available');
//         return;
//     }

//     // Ensure proper URL format
//     if (!url.startsWith('http')) {
//         url = 'https://' + url;
//     }

//     // Open in new tab
//     window.open(url, '_blank');
// }
// }

//===================================

// import { LightningElement, wire } from 'lwc';
// import getLoggedInAgentStats from '@salesforce/apex/SalesAgentProfileController.getLoggedInAgentStats';
// import getLeadData from '@salesforce/apex/LeadController.getLeadData';

// export default class SalesAgentHeader extends LightningElement {
//     agent;

//     @wire(getLoggedInAgentStats)
//     wiredAgent({ data, error }) {
//         if (data) {
//             this.agent = {
//                 ...data,
//                 initials: this.getInitials(data.name),
//                 revenue: this.formatCurrency(data.revenue)
//             };
//             console.log('this.agent ::: 61',this.agent);
//         } else if (error) {
//             console.error(error);
//         }
//     }

//     getInitials(name) {
//         if (!name) return '';
//         return name
//             .split(' ')
//             .map(word => word[0])
//             .join('')
//             .toUpperCase();
//     }

//     formatCurrency(value) {
//         return value
//             ? new Intl.NumberFormat('en-IN', {
//                 style: 'currency',
//                 currency: 'INR'
//             }).format(value)
//             : '₹0';
//     }
// }