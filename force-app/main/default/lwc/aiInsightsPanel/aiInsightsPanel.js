// import { LightningElement, api, wire } from 'lwc';
// import { getRecord } from 'lightning/uiRecordApi';

// // Fields from Lead (make sure these API names exist)
// import NEXT_BEST_ACTION from '@salesforce/schema/Lead.Next__c';
// import LEAD_SCORE from '@salesforce/schema/Lead.LeadScore__c';
// import CATEGORY_DESCRIPTION from '@salesforce/schema/Lead.Description';
// import MISSING_PARAMS from '@salesforce/schema/Lead.Missing_Parameters__c';

// export default class AiInsightsPanel extends LightningElement {
//     @api recordId;

//     leadData;
//     isLoading = true;
    
//     @wire(getRecord, {
        
//         recordId: '$recordId',
//         fields: [NEXT_BEST_ACTION, LEAD_SCORE, CATEGORY_DESCRIPTION, MISSING_PARAMS]
//     })
    
//     wiredLead({ data, error }) {
//         if (data) {
//             this.leadData = {
//                 nextBestAction: data.fields.Next__c?.value,
//                 leadScore: data.fields.LeadScore__c?.value,   // ✔ fixed
//                 categoryDescription: data.fields.Description?.value,
//                 missingParams: data.fields.Missing_Parameters__c?.value
//             };
//         } else if (error) {
//             console.error('Error fetching lead:', error);
//         }
//         this.isLoading = false;
//     }

//     get hasMissingParams() {
//         return this.leadData?.missingParams;
//     }
// }
import { LightningElement, api, wire } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';

import NEXT_BEST_ACTION from '@salesforce/schema/Lead.Next__c';
import LEAD_SCORE from '@salesforce/schema/Lead.LeadScore__c';
import CATEGORY_DESCRIPTION from '@salesforce/schema/Lead.Description';
import MISSING_PARAMS from '@salesforce/schema/Lead.Missing_Parameters__c';
import CONVERSION_STRATERGY from '@salesforce/schema/Lead.Conversion_Strategy__c'; 

export default class AiInsightsPanel extends LightningElement {
    @api recordId;

    leadData;
    isLoading = true;

    @wire(getRecord, {
        recordId: '$recordId',
        fields: [NEXT_BEST_ACTION, LEAD_SCORE, CATEGORY_DESCRIPTION, MISSING_PARAMS , CONVERSION_STRATERGY]
    })
    wiredLead({ data, error }) {
        if (data) {
            this.leadData = {
                nextBestAction: data.fields.Next__c?.value || '',
                leadScore: data.fields.LeadScore__c?.value || '',
                categoryDescription: data.fields.Description?.value || '',
                missingParams: data.fields.Missing_Parameters__c?.value || '',
                conversionStratergy: data.fields.Conversion_Strategy__c?.value || ''
            };
            console.log('lead data recieved from the llm model ::::66', this.leadData);
        } else if (error) {
            console.error('Lead fetch error:', error);
        }
        this.isLoading = false;
    }

    get hasMissingParams() {
        return this.leadData && this.leadData.missingParams;
    }
       showInsights = false;
    showStrategy = false;

    toggleInsights() {
        this.showInsights = !this.showInsights;
    }
    toggleStrategy() {
        this.showStrategy = !this.showStrategy;
    }

    get insightsArrow() {
        return this.showInsights ? "▲" : "▼";
    }

    get strategyArrow() {
        return this.showStrategy ? "▲" : "▼";
    }


    // ---------- GAUGE ----------
    get gaugeStyle() {
        if (!this.leadData) return "";
        let score = this.leadData.leadScore;
        let rotation = (score / 100) * 180;
        return `transform: rotate(${rotation - 180}deg);`;
        // return `transform: rotate(${rotation}deg);`;
    }

    get scoreLabel() {
        let score = this.leadData.leadScore;
        if (score < 40) return "Low Quality Lead";
        if (score < 70) return "Warm Lead";
        if (score < 90) return "High Potential";
        return "Hot Lead 🔥";
    }

    // ---------- Missing Parameters Progress Bars ----------
    get missingParamsList() {
        if (!this.leadData?.missingParams) return [];

        return this.leadData.missingParams.split('<br>:<br>').map((param, i) => {
            console.log('line::119 ', this.leadData.missingParams.split('}'));
            let width = Math.random() * (90 - 40) + 40; // 40–90% random
            return {
                label: param.trim(),
                style: `width:${width}%; animation: growBar 1.5s ease forwards;`
            };
        });
    }

    get hasMissingParams() {
        return this.leadData?.missingParams;
    }

    // ---------- AI Confidence Bars ----------
    get confidenceBars() {
        let score = this.leadData?.leadScore || 0;
        let bars = [];

        for (let i = 1; i <= 5; i++) {
            bars.push({
                id: i,
                style: `
                    opacity:${i <= score / 20 ? 1 : 0.25};
                    animation: pulseGlow ${i + 1}s infinite ease-in-out;
                `
            });
        }
        return bars;
    }
    // ---------- BULLET LISTS ----------
    get conversionStrategyList() {
        if (!this.leadData?.conversionStratergy) return [];
        return this.leadData.conversionStratergy
            .split(/\n|•|-|\u2022/)
            .map(item => item.trim())
            .filter(item => item);
    }

    get nextBestActionList() {
        if (!this.leadData?.nextBestAction) return [];
        return this.leadData.nextBestAction
            .split(/\n|•|-|\u2022/)
            .map(item => item.trim())
            .filter(item => item);
    }
    
    get confidenceBars() {
        let score = this.leadData?.leadScore || 0;
        let bars = [];

        // Decide color theme
        let gradient;
        if (score < 40) {
            gradient = 'linear-gradient(90deg, #ff4d4d, #ff0000)'; // RED
        } else if (score < 70) {
            gradient = 'linear-gradient(90deg, #ffd54f, #ffb300)'; // YELLOW
        } else {
            gradient = 'linear-gradient(90deg, #00e676, #00c853)'; // GREEN
        }

        for (let i = 1; i <= 5; i++) {
            bars.push({
                id: i,
                style: `
                    background: ${gradient};
                    opacity: ${i <= Math.ceil(score / 20) ? 1 : 0.25};
                    animation: pulseGlow ${i + 1}s infinite ease-in-out;
                `
            });
        }
        return bars;
    }


}