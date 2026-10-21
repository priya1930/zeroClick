// import { LightningElement, api, wire } from 'lwc';
// import sendLeadToAPI from '@salesforce/apex/LeadCalloutUtility.sendLeadToAPI';
// import { CurrentPageReference } from 'lightning/navigation';
// import { CloseActionScreenEvent } from 'lightning/actions';
// import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// export default class LeadSendToLLMButton extends LightningElement {

//     @api recordId;
//     isLoading = false;

//     @wire(CurrentPageReference)
//     setCurrentPageReference(currentPageReference) {
//         if (currentPageReference?.state?.recordId) {
//             this.recordId = currentPageReference.state.recordId;
//         }
//     }

//     connectedCallback() {
//         if (this.recordId) {
//             this.sendLead();
//         }
//     }

//     sendLead() {
//         if (!this.recordId) return;

//         this.isLoading = true;

//         sendLeadToAPI({ leadId: this.recordId })
//             .then(() => {

//                 // 🔹 Success toast
//                 this.dispatchEvent(
//                     new ShowToastEvent({
//                         title: 'Success',
//                         message: 'AI Score updated successfully!',
//                         variant: 'success'
//                     })
//                 );

//                 // 🔹 Refresh page
//                 eval("$A.get('e.force:refreshView').fire();");
//             })
//             .catch(error => {
//                 console.error('API Error:', error);
//             })
//             .finally(() => {
//                 this.isLoading = false;

//                 // 🔹 Auto-close modal
//                 this.dispatchEvent(new CloseActionScreenEvent());
//             });
//     }
// }

import { LightningElement, api, wire } from 'lwc';
import sendLeadToAPI from '@salesforce/apex/LeadCalloutUtility.sendLeadToAPI';
import { CurrentPageReference } from 'lightning/navigation';
import { CloseActionScreenEvent } from 'lightning/actions';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class LeadSendToLLMButton extends LightningElement {

    @api recordId;
    isLoading = false;

    // UI animated state
    currentStep = "Analyzing Lead";
    animatedDots = "";
    progress = 10; // Start slightly visible

    intervalDots;
    intervalSteps;

    @wire(CurrentPageReference)
    setCurrentPageReference(currentPageReference) {
        if (currentPageReference?.state?.recordId) {
            this.recordId = currentPageReference.state.recordId;
        }
    }

    connectedCallback() {
        if (this.recordId) {
            this.startAnimations();
            this.sendLead();
        }
    }

    // Animated dots + Step changes + Progress bar
    startAnimations() {
        this.isLoading = true;

        // animated “...”
        this.intervalDots = setInterval(() => {
            this.animatedDots =
                this.animatedDots.length >= 3 ? "" : this.animatedDots + ".";
        }, 450);

        // Update steps + progress bar
        this.intervalSteps = setInterval(() => {
            if (this.progress < 30) {
                this.currentStep = "Analyzing Lead";
                this.progress += 8;
            } else if (this.progress < 65) {
                this.currentStep = "Fetching AI Score";
                this.progress += 12;
            } else if (this.progress < 100) {
                this.currentStep = "Updating Salesforce Record";
                this.progress += 10;
            }
        }, 700);
    }

    // dynamic progress style
    get progressStyle() {
        return `width:${this.progress}%;`;
    }

    sendLead() {
        sendLeadToAPI({ leadId: this.recordId })
            .then(() => {
                // Success toast
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: "Success",
                        message: "AI Score updated successfully!",
                        variant: "success"
                    })
                );

                // Refresh record page
                eval("$A.get('e.force:refreshView').fire();");
            })
            .catch(error => {
                console.error("API Error:", error);
            })
            .finally(() => {
                this.cleanupAnimations();
                this.dispatchEvent(new CloseActionScreenEvent());
            });
    }

    cleanupAnimations() {
        clearInterval(this.intervalDots);
        clearInterval(this.intervalSteps);
        this.isLoading = false;
    }
}