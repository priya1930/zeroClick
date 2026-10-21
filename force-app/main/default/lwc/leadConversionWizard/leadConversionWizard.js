import { LightningElement, api, track, wire } from 'lwc';
import getLeadSummary from '@salesforce/apex/LeadConversionController.getLeadSummary';
import getOrgCurrency from '@salesforce/apex/LeadConversionController.getOrgCurrency';
import convertLead from '@salesforce/apex/LeadConversionController.convertLead';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getContactsByAccount from '@salesforce/apex/LeadConversionController.getContactsByAccount';
import { getRecord } from 'lightning/uiRecordApi';
import ACCOUNT_NAME from '@salesforce/schema/Account.Name';
import { NavigationMixin } from 'lightning/navigation';
import zeroClickButtonsPermissions from '@salesforce/customPermission/Export_Import_CSV';
export default class LeadConversionWizard extends NavigationMixin(LightningElement) {


    // opportunity functionality
    @track createOpportunity = false;
    @track opportunityOption; // only "new" for now
    @track newOpportunityName = '';
    @track reviewOpportunityName;
    // opportunity functionality


    @track reviewAccountName;
    @track reviewContactName;

    //step 4

    // @api allSelectedIds = [];

    @api showPopup = false;
    @track isLoading = false;
    @track currentStep = 0;
    @track lead = null;

    accountOption;
    contactOption;

    newAccountName = '';
    newContactName = '';

    selectedAccountId;
    selectedContactId;
    selectedLeadId
    @track contactsForSelectedAccount = [];

    get isStep1() { return this.currentStep === 0; }
    get isStep2() { return this.currentStep === 1; }
    get isStep3() { return this.currentStep === 2; }
    get isStep4() { return this.currentStep === 3; }
    get isStep5() { return this.currentStep === 4; }

    get isNewAccount() {
        return this.accountOption === 'new';
    }
    get nextButtonLabel() {
        return this.isStep4 ? 'Convert Lead' : 'Next';
    }


    get isExistingAccount() {
        return this.accountOption === 'existing';
    }

    get isNewContact() {
        return this.contactOption === 'new';
    }
    get isFirstStep() {
        return this.currentStep === 0;
    }

    get isExistingContact() {
        return this.contactOption === 'existing';
    }

    /* ================= ACTIONS ================= */
    // @api
    // open(leadId) {

    //     if (!leadId) {
    //         this.toast('Error', 'Invalid Lead selection', 'error');
    //         return;
    //     }

    //     this.selectedLeadId = leadId;
    //      console.log('selectedLeadId:: 84:: ', this.selectedLeadId);
    //     this.showPopup = true;
    //     this.currentStep = 0;

    //     this.loadLead();
    // }
    @api
    open(leadId) {
        console.log('========== OPEN WIZARD ==========');
        console.log('Received leadId:', leadId);

        if (!leadId) {
            console.error('OPEN FAILED: No Lead Id received');

            this.toast(
                'Error',
                'Invalid Lead selection',
                'error'
            );

            return;
        }

        this.selectedLeadId = leadId;

        console.log(
            'selectedLeadId after assignment:',
            this.selectedLeadId
        );

        // Reset wizard state
        this.currentStep = 0;
        this.lead = null;

        this.accountOption = null;
        this.contactOption = null;

        this.selectedAccountId = null;
        this.selectedContactId = null;

        this.newAccountName = '';
        this.newContactName = '';

        this.createOpportunity = false;
        this.newOpportunityName = '';

        // Open modal
        this.showPopup = true;

        console.log('showPopup:', this.showPopup);
        console.log('currentStep:', this.currentStep);

        // Load lead
        this.loadLead();
    }

    closePopup() {
        this.showPopup = false;
        this.resetWizard();
        this.currentStep = 0;

        this.dispatchEvent(new CustomEvent('close'));
    }


//    loadLead() {
//     this.isLoading = true;

//     console.log('LOAD LEAD - selectedLeadId:', this.selectedLeadId);

//     if (!this.selectedLeadId) {
//         console.error('ERROR: selectedLeadId is undefined');
//         this.isLoading = false;
//         this.toast(
//             'Error',
//             'Lead Id is missing',
//             'error'
//         );
//         return;
//     }

//     getLeadSummary({
//         leadId: this.selectedLeadId

//     })
//         .then(res => {
//             console.log('leadId : ',leadId);
//             console.log('Lead response:', res);
//             console.log('Lead response JSON:', JSON.stringify(res));

//             this.lead = res;

//             // IMPORTANT: Ensure Lead Id is preserved
//             if (res && res.Id) {
//                 this.selectedLeadId = res.Id;
//             }

//             console.log('Final selectedLeadId:', this.selectedLeadId);
//             console.log('Final lead.Id:', this.lead?.Id);
//         })
//         .catch(error => {
//             console.error('GET LEAD ERROR:', error);

//             this.toast(
//                 'Error',
//                 error?.body?.message || 'Unable to load Lead',
//                 'error'
//             );
//         })
//         .finally(() => {
//             this.isLoading = false;
//         });
// }
    loadLead() {
        console.log('========== LOAD LEAD START ==========');
        console.log('selectedLeadId:', this.selectedLeadId);

        this.isLoading = true;

        if (!this.selectedLeadId) {
            console.error('ERROR: selectedLeadId is undefined');

            this.isLoading = false;

            this.toast(
                'Error',
                'Lead Id is missing',
                'error'
            );

            return;
        }

        getLeadSummary({
            leadId: this.selectedLeadId
        })
            .then(res => {
                console.log('========== GET LEAD SUCCESS ==========');
                console.log('Lead response:', res);
                console.log('Lead response JSON:', JSON.stringify(res));

                this.lead = res;

                if (res && res.Id) {
                    this.selectedLeadId = res.Id;
                }

                console.log('Final selectedLeadId:', this.selectedLeadId);
                console.log('Final lead.Id:', this.lead?.Id);
            })
            .catch(error => {
                console.error('========== GET LEAD FAILED ==========');
                console.error('Full Error:', error);
                console.error('Error Body:', error?.body);
                console.error('Error Message:', error?.body?.message);

                this.toast(
                    'Error',
                    error?.body?.message || 'Unable to load Lead',
                    'error'
                );
            })
            .finally(() => {
                console.log('========== LOAD LEAD FINISHED ==========');
                this.isLoading = false;
            });
    }

    nextStep() {
        if (this.currentStep === 1) {
            if (!this.accountOption || !this.contactOption) {
                this.toast('Error', 'Please select Account and Contact options', 'error');
                return;
            }
        }

        if (this.isStep4) {
            this.convert();
            return;
        }
        this.currentStep++;
    }
    get showBackButton() {
        return !this.isStep5 && !this.isStep1;
    }
    get showNextButton() {
        return !this.isStep5;
    }

    get isLeadQualified() {
        return this.lead?.Status === 'Qualified';
    }

    prevStep() {
        this.currentStep--;
    }
    closePopup() {
        this.showPopup = false;
        this.resetWizard();
        this.currentStep = 0;
    }
    
    connectedCallback() {
    getOrgCurrency()
        .then(result => {
            this.orgCurrency = result;
        })
        .catch(error => {
            console.error(error);
        });
}

 /*   convert() {
        // if (this.lead?.Status !== 'Qualified') {
        //     this.toast(
        //         'Error',
        //         'Lead cannot be converted. Please update the Lead Status to "Qualified".',
        //         'error'
        //     );
        //     return;
        // }   
        this.isLoading = true;
        convertLead({
            leadId: this.lead.Id,
            accountOption: this.accountOption,
            contactOption: this.contactOption,
            existingAccountId: this.selectedAccountId,
            existingContactId: this.selectedContactId,
            createOpportunity: this.createOpportunity,
            opportunityName: this.newOpportunityName
        })
            .then(accountId => {
                this.currentStep = 4; // Step 5
                this.toast('Success', 'Lead converted successfully', 'success');

                // ⏱ Redirect after short delay
                setTimeout(() => {
                    this[NavigationMixin.Navigate]({
                        type: 'standard__recordPage',
                        attributes: {
                            recordId: accountId,
                            objectApiName: 'Account',
                            actionName: 'view'
                        }
                    });
                }, 2000);
            })
            .finally(() => this.isLoading = false);
    }
*/
convert() {

    console.log('========== CONVERT START ==========');
    console.log('selectedLeadId:', this.selectedLeadId);
    console.log('lead:', this.lead);
    console.log('lead.Id:', this.lead.Id);    //this.lead?.Id

    // Use selectedLeadId as the source of truth
    const leadId = this.selectedLeadId || this.lead?.Id;

    console.log('FINAL LEAD ID FOR CONVERSION:', leadId);

    if (!leadId) {
        console.error('❌ Lead Id is undefined');

        this.toast(
            'Error',
            'Lead Id is missing. Please close and reopen the conversion wizard.',
            'error'
        );

        return;
    }

    this.isLoading = true;

    console.log('========== CALLING APEX ==========');
    console.log('Lead Id:', leadId);
    console.log('Account Option:', this.accountOption);
    console.log('Contact Option:', this.contactOption);
    console.log('Account Id:', this.selectedAccountId);
    console.log('Contact Id:', this.selectedContactId);
    console.log('Create Opportunity:', this.createOpportunity);
    console.log('Opportunity Name:', this.newOpportunityName);

    convertLead({
        leadId: leadId,
        accountOption: this.accountOption,
        contactOption: this.contactOption,
        existingAccountId: this.selectedAccountId,
        existingContactId: this.selectedContactId,
        createOpportunity: this.createOpportunity,
        opportunityName: this.newOpportunityName
    })
        .then(accountId => {

            console.log('========== CONVERSION SUCCESS ==========');
            console.log('Account Id:', accountId);

            this.currentStep = 4;

            this.toast(
                'Success',
                'Lead converted successfully',
                'success'
            );

            setTimeout(() => {
                this[NavigationMixin.Navigate]({
                    type: 'standard__recordPage',
                    attributes: {
                        recordId: accountId,
                        objectApiName: 'Account',
                        actionName: 'view'
                    }
                });
            }, 2000);
        })
        .catch(error => {

            console.error('========== CONVERSION FAILED ==========');
            console.error('Full Error:', error);
            console.error('Error Body:', error?.body);
            console.error('Error Message:', error?.body?.message);

            let errorMessage = 'Lead conversion failed.';

            if (error?.body?.message) {
                errorMessage = error.body.message;
            } else if (error?.message) {
                errorMessage = error.message;
            }

            this.toast(
                'Conversion Failed',
                errorMessage,
                'error'
            );
        })
        .finally(() => {

            console.log('========== CONVERSION FINISHED ==========');

            this.isLoading = false;
        });
}

    handleAccountChange(e) {
        this.accountOption = e.target.value;

        this.selectedAccountId = null;
        this.contactsForSelectedAccount = [];
        this.selectedContactId = null;

        if (this.accountOption === 'new') {
            this.newAccountName = this.lead?.Company || '';
            this.reviewAccountName = this.newAccountName;
        }
    }


    handleContactChange(e) {
        this.contactOption = e.target.value;

        if (this.contactOption === 'new') {
            this.newContactName = this.lead?.Name || '';
            this.reviewContactName = this.newContactName;
            this.selectedContactId = null;
        }

        if (
            this.contactOption === 'existing' &&
            this.selectedAccountId
        ) {
            this.loadContactsForAccount(this.selectedAccountId);
        }
    }


    handleNewAccountNameChange(e) {
        this.newAccountName = e.target.value;
        this.reviewAccountName = this.newAccountName;
    }

    handleNewContactNameChange(e) {
        this.newContactName = e.target.value;
        this.reviewContactName = this.newContactName;
    }



    @wire(getRecord, {
        recordId: '$selectedAccountId',
        fields: [ACCOUNT_NAME]
    })
    wiredAccount({ data, error }) {
        if (data) {
            this.reviewAccountName = data.fields.Name.value;
        }
        if (error) {
            this.toast('Error', 'Unable to fetch Account name', 'error');
        }
    }




    handleAccountLookup(event) {
        this.selectedAccountId = event.detail.recordId;
        // this.reviewAccountName = event.detail.recordName;
        this.selectedContactId = null; // clear contact selection
        if (this.contactOption === 'existing') {
            this.loadContactsForAccount(this.selectedAccountId);
        }
    }

    loadContactsForAccount(accountId) {
        getContactsByAccount({ accountId })
            .then(result => {
                this.contactsForSelectedAccount = result;
            })
            .catch(err => {
                this.toast('Error', 'Failed to fetch contacts for selected account', 'error');
            });
    }



    get contactOptions() {
        return this.contactsForSelectedAccount?.map(c => ({
            label: c.Name,
            value: c.Id
        })) || [];
    }

    handleContactSelection(event) {
        this.selectedContactId = event.detail.value;
        const selected = this.contactsForSelectedAccount.find(
            c => c.Id === this.selectedContactId
        );

        this.reviewContactName = selected?.Name;
    }
    //step 3

    get leadStatus() {
        return this.lead?.Status;
    }

    get leadOwner() {
        return this.lead?.Owner?.Name;
    }

    get conversionReason() {
        return this.lead?.Conversion_Reason__c;
    }

    get productInterest() {
        return this.lead?.ProductInterest__c;
    }

    get technology() {
        return this.lead?.Technology__c;
    }

    get annualRevenue() {
        return this.lead?.AnnualRevenue;
    }



    toast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }




    handleOpportunityToggle(event) {
        this.createOpportunity = event.target.checked;

        if (this.createOpportunity) {
            // Auto populate from Lead Company
            this.newOpportunityName = this.lead?.Company || '';
            this.reviewOpportunityName = this.newOpportunityName;
        } else {
            this.newOpportunityName = null;
            this.reviewOpportunityName = null;
        }
    }

    handleOpportunityOptionChange(event) {
        this.opportunityOption = event.target.value;
    }

    handleOpportunityNameChange(event) {
        this.newOpportunityName = event.target.value;
        this.reviewOpportunityName = this.newOpportunityName;
    }

    // Total steps in the wizard
    get totalSteps() {
        return 5;
    }

    // Current step number (1-based)
    get currentStepNumber() {
        return this.currentStep + 1;
    }

    // Step titles for each step
    get currentStepTitle() {
        const titles = [
            'Lead Overview',
            'Select Account & Contact',
            'Lead Qualification & Technology',
            'Review & Confirm',
            'Conversion Complete'
        ];
        return titles[this.currentStep] || '';
    }
   /* resetWizard() {
        // STEP
        this.currentStep = 1;

        // ACCOUNT
        this.accountOption = null;
        this.selectedAccountId = null;
        this.newAccountName = '';
        this.reviewAccountName = '';

        // CONTACT
        this.contactOption = null;
        this.selectedContactId = null;
        this.newContactName = '';
        this.reviewContactName = '';

        // DATA
        this.contactsForSelectedAccount = [];

        // UI
        this.showWizard = false;

        // 🔥 FORCE RECORD PICKER RESET
        this.accountPickerKey = Date.now();
        this.contactPickerKey = Date.now();
    }
*/

resetWizard() {

    this.currentStep = 0;

    // LEAD
    this.selectedLeadId = null;
    this.lead = null;

    // ACCOUNT
    this.accountOption = null;
    this.selectedAccountId = null;
    this.newAccountName = '';
    this.reviewAccountName = '';

    // CONTACT
    this.contactOption = null;
    this.selectedContactId = null;
    this.newContactName = '';
    this.reviewContactName = '';

    // OPPORTUNITY
    this.createOpportunity = false;
    this.opportunityOption = null;
    this.newOpportunityName = '';
    this.reviewOpportunityName = '';

    // DATA
    this.contactsForSelectedAccount = [];

    // PICKERS
    this.accountPickerKey = Date.now();
    this.contactPickerKey = Date.now();
}

}