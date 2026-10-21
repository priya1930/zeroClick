import { LightningElement, wire } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';
import getTeamMembers from '@salesforce/apex/SalesAgentProfileController.getTeamMembers';
import USER_ID from '@salesforce/user/Id';

const USER_FIELDS = [
    'User.Id',
    'User.Name',
    'User.Title',
    'User.Department',
    'User.Email',
    'User.ManagerId',
    'User.Manager.Name',
    'User.Manager.Title',
    // Custom fields
    'User.LinkedIn__c',
    'User.Designation__c',
    'User.UserId__c',
    'User.Startworkinghours__c',
    'User.Endingworkinghours__c',
    'User.Country'
];

export default class SalesAgentProfile extends LightningElement {
    agent;
    contactInfo;
    manager;
    managerId;
    teamMembers = [];

    isLoading = true;
    currentTime = '';

    // 🔹 TAB STATE
    activeTab = 'overview';

    // ================= USER + MANAGER =================
    @wire(getRecord, { recordId: USER_ID, fields: USER_FIELDS })
    wiredUser({ data, error }) {
        console.log('Wired User Data:', data);
        console.log('userId:', USER_ID);
        console.log('userId USER_FIELDS:', USER_FIELDS);
        if (data) {
            this.agent = {
                id:         data.id,
                name:       data.fields.Name.value,
                role:       data.fields.Title?.value,
                department: data.fields.Department?.value,
                email:      data.fields.Email?.value
            };

            const workHoursDisplay = this._buildWorkHoursDisplay(
                data.fields.Startworkinghours__c?.value,
                data.fields.Endingworkinghours__c?.value
            );

            this.contactInfo = {
                email:           data.fields.Email?.value           || '',
                chat:            data.fields.ChatterNickname?.value || '',
                workLocation:    data.fields.Country?.value         || '',
                jobTitle:        data.fields.Title?.value           || '',
                department:      data.fields.Department?.value      || '',
                businessAddress: data.fields.Address__c?.value      || '',
                // New fields
                linkedIn:        data.fields.LinkedIn__c?.value     || '',
                designation:     data.fields.Designation__c?.value  || '',
                employeeId:      data.fields.UserId__c?.value       || '',
                workHoursDisplay
            };
            console.log(this.contactInfo, 'the contact info');

            if (data.fields.ManagerId?.value) {
                this.managerId = data.fields.ManagerId.value;
                this.manager = {
                    id:   this.managerId,
                    name: data.fields.Manager.value.fields.Name.value,
                    role: data.fields.Manager.value.fields.Title?.value
                };
                console.log(this.manager, 'the data of manager line::59');
                this.fetchTeamMembers();
            }

            setTimeout(() => {
                this.isLoading = false;
                console.log('This runs after 2 seconds');
            }, 2000);

        } else if (error) {
            console.error(error);
            this.isLoading = false;
        }
    }

    /**
     * Build a human-readable work hours string.
     *
     * @param {string|null} startVal  – LDS DateTime value (ISO string) from Startworkinghours__c
     * @param {number|null} endVal    – LDS Time value (ms since midnight) from Endingworkinghours__c
     * @returns {string}  e.g. "8:00 AM - 5:00 PM"
     */
    _buildWorkHoursDisplay(startVal, endVal) {
        if (!startVal && !endVal) return '';

        const fmt = (h, m) => {
            const ampm = h >= 12 ? 'PM' : 'AM';
            const h12  = h % 12 === 0 ? 12 : h % 12;
            return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
        };

        let startStr = '';
        let endStr   = '';

        // Startworkinghours__c → DateTime → LDS returns ISO string e.g. "2024-01-01T08:00:00.000Z"
        if (startVal) {
            const d = new Date(startVal);
            startStr = fmt(d.getHours(), d.getMinutes());
        }

        // Endingworkinghours__c → Time → LDS returns milliseconds since midnight (integer)
        if (endVal !== null && endVal !== undefined) {
            const totalMs = Number(endVal);
            const totalMin = Math.floor(totalMs / 60000);
            const h = Math.floor(totalMin / 60);
            const m = totalMin % 60;
            endStr = fmt(h, m);
        }

        if (startStr && endStr)  return `${startStr} - ${endStr}`;
        if (startStr)            return startStr;
        return endStr;
    }

    // ================= TEAM MEMBERS =================
    fetchTeamMembers() {
        getTeamMembers({ managerId: this.managerId })
            .then(result => {
                this.teamMembers = result;
            })
            .catch(error => {
                console.error(error);
            });
    }

    // ================= TAB HANDLING =================
    handleTabClick(event) {
        const tab = event.currentTarget.dataset.tab;
        if (this.activeTab === tab) return;

        this.isLoading = true;
        setTimeout(() => {
            this.activeTab   = tab;
            this.isLoading   = false;
        }, 300);
    }

    // ================= TAB VISIBILITY =================
    get isOverviewTab()      { return this.activeTab === 'overview';      }
    get isContactTab()       { return this.activeTab === 'contact';       }
    get isOrganisationTab()  { return this.activeTab === 'organisation';  }

    // ================= TAB ACTIVE CLASSES (LWC SAFE) =================
    get overviewTabClass()     { return `tab-button ${this.activeTab === 'overview'     ? 'active' : ''}`; }
    get contactTabClass()      { return `tab-button ${this.activeTab === 'contact'      ? 'active' : ''}`; }
    get organisationTabClass() { return `tab-button ${this.activeTab === 'organisation' ? 'active' : ''}`; }

    // ================= TIME =================
    connectedCallback() {
        this.updateTime();
        this._timer = setInterval(() => this.updateTime(), 60000);
    }

    disconnectedCallback() {
        clearInterval(this._timer);
    }

    updateTime() {
        const now = new Date();
        this.currentTime = `${now.getHours().toString().padStart(2, '0')}:${now
            .getMinutes()
            .toString()
            .padStart(2, '0')}`;
    }

    get emailLink() {
        return this.contactInfo?.email ? `mailto:${this.contactInfo.email}` : '';
    }

    get chatLink() {
        return this.contactInfo?.chat ? `mailto:${this.contactInfo.chat}` : '';
    }

    get linkedInLink() {
        return this.contactInfo?.linkedIn || '';
    }
}





// import { LightningElement, wire } from 'lwc';
// import getAgentProfile from '@salesforce/apex/SalesAgentProfileController.getAgentProfile';
// import USER_ID from '@salesforce/user/Id';

// const FIELDS = [
//     'User.Name',
//     'User.Title',
//     'User.Department',
//     'User.Email',
//     'User.Phone',
//     'User.ManagerId',
//     'User.Location__c'
// ];

// export default class SalesAgentProfile extends LightningElement {
//     agent;
//     contactInfo;
//     teamMembers = [];
//     manager;

//     isLoading = true;
//     activeTab = 'overview';
//     currentTime = '';

//     // Load profile
//     @wire(getAgentProfile, { userId: USER_ID , fields: FIELDS})
//     wiredProfile({ data, error }) {
//         this.isLoading = false;
//         if (data) {
//             this.agent = data.agent || null;
//             this.contactInfo = data.contactInfo || null;
//             this.teamMembers = data.teamMembers || [];
//             this.manager = data.manager || null;
//         } else if (error) {
//             // Optionally surface a UI message here
//             // eslint-disable-next-line no-console
//             console.error('getAgentProfile error', error);
//         }
//     }

//     connectedCallback() {
//         this.updateTime();
//         this._timeHandle = setInterval(() => this.updateTime(), 60000);
//     }

//     disconnectedCallback() {
//         if (this._timeHandle) {
//             clearInterval(this._timeHandle);
//         }
//     }

//     updateTime() {
//         const now = new Date();
//         const hours = now.getHours().toString().padStart(2, '0');
//         const minutes = now.getMinutes().toString().padStart(2, '0');
//         this.currentTime = `${hours}:${minutes}`;
//     }

//     get emailLink() {
//         return this.contactInfo?.email ? `mailto:${this.contactInfo.email}` : undefined;
//     }

//     get chatLink() {
//         return this.contactInfo?.chat ? `mailto:${this.contactInfo.chat}` : undefined;
//     }

//     handleTabClick(event) {
//         const tab = event.currentTarget.dataset.tab;
//         if (this.activeTab === tab) return;

//         this.isLoading = true;
//         setTimeout(() => {
//             this.activeTab = tab;
//             this.isLoading = false;
//         }, 300);
//     }

//     get isOverviewTab() {
//         return this.activeTab === 'overview';
//     }
//     get isContactTab() {
//         return this.activeTab === 'contact';
//     }
//     get isOrganisationTab() {
//         return this.activeTab === 'organisation';
//     }
// }