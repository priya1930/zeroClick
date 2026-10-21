import { LightningElement, api, wire } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';
import NEXT_BEST_ACTION from '@salesforce/schema/Lead.Next__c';
import LEAD_SCORE from '@salesforce/schema/Lead.LeadScore__c';
import CATEGORY_DESCRIPTION from '@salesforce/schema/Lead.Description';
import MISSING_PARAMS from '@salesforce/schema/Lead.Missing_Parameters__c';
import CONVERSION_STRATERGY from '@salesforce/schema/Lead.Conversion_Strategy__c';

export default class AiInsightsPanel extends LightningElement {
    @api recordId;

    leadData = {};
    isLoading = true;
    showInsights = false;
    showStrategy = false;

    @wire(getRecord, {
        recordId: '$recordId',
        fields: [NEXT_BEST_ACTION, LEAD_SCORE, CATEGORY_DESCRIPTION, MISSING_PARAMS, CONVERSION_STRATERGY]
    })
    wiredLead({ data, error }) {
        if (data) {
            this.leadData = {
                nextBestAction: data.fields.Next__c?.value || '',
                leadScore: data.fields.LeadScore__c?.value || 0,
                categoryDescription: data.fields.Description?.value || '',
                missingParams: data.fields.Missing_Parameters__c?.value || '',
                conversionStratergy: data.fields.Conversion_Strategy__c?.value || ''
            };
            this.renderGauge();
        }
        this.isLoading = false;
    }

    // ----------------- Gauge -----------------
    renderGauge() {
        const canvas = this.template.querySelector('canvas.ai-gauge');
        if (!canvas || !this.leadData.leadScore) return;

        const ctx = canvas.getContext('2d');
        const score = this.leadData.leadScore;
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const radiusOuter = 70;
        const radiusInner = 48;
        const startAngle = Math.PI * 0.8;
        const endAngle = Math.PI * 2.2;
        const totalAngle = endAngle - startAngle;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Background ring
        ctx.beginPath();
        ctx.arc(cx, cy, (radiusOuter + radiusInner) / 2, startAngle, endAngle);
        ctx.lineWidth = radiusOuter - radiusInner;
        ctx.strokeStyle = 'rgba(0,0,0,0.1)';
        ctx.stroke();

        // Segmented foreground using Salesforce colors
        const segColors = ['#52c41a','#1589ee','#ffb75d','#ff4d4f'];
        const segCount = 4;
        const segSpacing = 0.06;
        let filledAngle = totalAngle * (score / 100);
        let currentStart = startAngle;

        for (let i = 0; i < segCount; i++) {
            const segAngle = totalAngle / segCount - segSpacing;
            const segEnd = currentStart + segAngle;
            const segFillEnd = Math.min(segEnd, startAngle + filledAngle);
            if (segFillEnd <= currentStart) break;

            const grd = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            grd.addColorStop(0, segColors[i]);
            grd.addColorStop(1, 'rgba(255,255,255,0.7)');

            ctx.beginPath();
            ctx.arc(cx, cy, (radiusOuter + radiusInner) / 2, currentStart, segFillEnd);
            ctx.lineWidth = radiusOuter - radiusInner;
            ctx.strokeStyle = grd;
            ctx.stroke();

            currentStart += segAngle + segSpacing;
        }
    }

    // ----------------- Pills -----------------
    toggleInsights() {
        this.showInsights = !this.showInsights;
    }
    toggleStrategy() {
        this.showStrategy = !this.showStrategy;
    }
    get insightsArrow() {
        return this.showInsights ? '▲' : '▼';
    }
    get strategyArrow() {
        return this.showStrategy ? '▲' : '▼';
    }

    // ----------------- Labels -----------------
    get scoreLabel() {
        const score = this.leadData.leadScore || 0;
        if (score < 40) return 'Low Quality Lead';
        if (score < 70) return 'Warm Lead';
        if (score < 90) return 'High Potential';
        return 'Hot Lead 🔥';
    }

    get hasMissingParams() {
        return this.leadData?.missingParams;
    }

    get missingParamsList() {
        if (!this.leadData?.missingParams) return [];
        return this.leadData.missingParams.split(',').map(param => {
            const width = Math.random() * 50 + 40; // 40–90%
            return { label: param.trim(), style: `width:${width}%; animation: growBar 1.5s ease forwards;` };
        });
    }

    get confidenceBars() {
        const score = this.leadData?.leadScore || 0;
        const bars = [];
        for (let i = 1; i <= 5; i++) {
            bars.push({
                id: i,
                style: `opacity:${i <= score / 20 ? 1 : 0.25}; animation: pulseGlow ${i + 1}s infinite ease-in-out;`
            });
        }
        return bars;
    }
}