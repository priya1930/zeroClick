import { LightningElement, api } from 'lwc';
import { loadScript } from 'lightning/platformResourceLoader';
import chartjs from '@salesforce/resourceUrl/chartjs';

export default class ZeroClickLeadScoreSlider extends LightningElement {
    @api lead;

    chartInitialized = false;
    chart;

    /* ── Lifecycle ── */

    renderedCallback() {
        if (this.chartInitialized) return;
        this.chartInitialized = true;

        loadScript(this, chartjs)
            .then(() => this.initializeChart())
            .catch(error => console.error('ChartJS load error', error));
    }

    initializeChart() {
        const canvas = this.template.querySelector('canvas');
        if (!canvas) return;

        const score     = this.scoreValue;
        const remaining = 100 - score;
        const ctx       = canvas.getContext('2d');

        this.chart = new window.Chart(ctx, {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [score, remaining],
                    backgroundColor: [this.scoreColor, '#cccccc'],
                    borderWidth: 0
                }]
            },
            options: {
                cutout: '75%',
                plugins: {
                    legend:  { display: false },
                    tooltip: { enabled: false }
                }
            }
        });
    }

    /* ── Actions ── */

    close() {
        this.dispatchEvent(new CustomEvent('close'));
    }

    /* ── Basic Getters ── */

    get initial() {
        return this.lead?.Name?.charAt(0)?.toUpperCase() || '';
    }

    get hasScore() {
        return Number(this.lead?.LeadScore__c) > 0;
    }

    get scoreValue() {
        return Number(this.lead?.LeadScore__c) || 0;
    }

    get remainingScore() {
        return 100 - this.scoreValue;
    }

    get statusClass() {
        return `status ${(this.lead?.Status || '').toLowerCase()}`;
    }

    /* ── Dynamic Score Color ── */

    get scoreColor() {
        const s = this.scoreValue;
        if (s >= 70) return '#147233'; 
        if (s >= 40) return '#f59e0b'; 
        return '#ef4444';                 }

    /** Inline style for the score number so it matches chart color */
    get scoreNumStyle() {
        return `color: ${this.scoreColor};`;
    }

    /** Inline style for the dynamic legend dot */
    get legendDotStyle() {
        return `background: ${this.scoreColor};`;
    }

    /* ── Dynamic Score Breakdown Labels ── */

    get legendHighLabel() {
        const s = this.scoreValue;
        if (s >= 70) return `High Potential — ${s}`;
        if (s >= 40) return `Medium Potential — ${s}`;
        return `Low Potential  — ${s}`;
    }

    get legendHighDesc() {
        const s = this.scoreValue;
        if (s >= 70) return 'Strong fit for conversion. Strong engagement signals.';
        if (s >= 40) return 'Moderate fit. Nurture required before conversion.';
        return 'Weak signals. Significant nurturing needed.';
    }


    get ringStyle() {
        const radius        = 60;
        const circumference = 2 * Math.PI * radius;
        const offset        = circumference - (this.scoreValue / 100) * circumference;
        return `stroke-dasharray:${circumference}; stroke-dashoffset:${offset}`;
    }

    get ringClass() {
        const s = this.scoreValue;
        if (s >= 70) return 'ring-value high';
        if (s >= 40) return 'ring-value medium';
        return 'ring-value low';
    }

    get hasAnyInsight() {
        return (
            this.nextActionsList.length > 0 ||
            this.missingParamsList.length > 0 ||
            this.conversionStrategyList.length > 0
        );
    }

    get nextActionsList() {
        const value = this.lead?.Next__c;
        if (!value) return [];
        return value.split('.').map(i => i.trim()).filter(Boolean);
    }

    get conversionStrategyList() {
        const value = this.lead?.Conversion_Strategy__c;
        if (!value) return [];
        return value.split('.').map(i => i.trim()).filter(Boolean);
    }

    get missingParams() {
        const value = this.lead?.Missing_Parameters__c;
        if (!value) return '';
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed.join(', ') : value;
        } catch {
            return value;
        }
    }

    get missingParamsList() {
        const value = this.missingParams;
        if (!value) return [];
        return value.split(',').map(i => i.trim()).filter(Boolean);
    }
}



//=======================initiall code 
// import { LightningElement, api } from 'lwc';
// import { loadScript } from 'lightning/platformResourceLoader';
// import chartjs from '@salesforce/resourceUrl/chartjs';

// export default class ZeroClickLeadScoreSlider extends LightningElement {
//     @api lead;

//     close() {
//         this.dispatchEvent(new CustomEvent('close'));
//     }

//     get initial() {
//         return this.lead?.Name?.charAt(0)?.toUpperCase() || '';
//     }
//     get hasScore() {
//         return Number(this.lead?.LeadScore__c) > 0;
//     }

//     get scoreValue() {
//         return Number(this.lead?.LeadScore__c) || 0;
//     }



//     /*--------------- create chart-------------------------*/

    




//     /* ---------------- SCORE ---------------- */

//     get scoreValue() {
//         return Number(this.lead?.LeadScore__c) || 0;
//     }

//     get ringStyle() {
//         const radius = 60;
//         const circumference = 2 * Math.PI * radius;
//         const offset = circumference - (this.scoreValue / 100) * circumference;

//         return `stroke-dasharray:${circumference}; stroke-dashoffset:${offset}`;
//     }

//     /** 🔥 FIX: ring color based on score */
//     get ringClass() {
//         let level = 'low';

//         if (this.scoreValue >= 70) {
//             level = 'high';
//         } else if (this.scoreValue >= 40) {
//             level = 'medium';
//         }

//         return `ring-value ${level}`;
//     }

//     get statusClass() {
//         return `status ${this.lead?.Status?.toLowerCase() || ''}`;
//     }

//     /* ---------------- AI DATA ---------------- */

//     get scoreReasons() {
//         try {
//             return JSON.parse(this.lead?.ScoreReasons__c || '[]');
//         } catch {
//             return [];
//         }
//     }

//     get missingParams() {
//         const value = this.lead?.Missing_Parameters__c;
//         if (!value) return '';

//         try {
//             const parsed = JSON.parse(value);
//             return Array.isArray(parsed) ? parsed.join(', ') : value;
//         } catch {
//             return value;
//         }
//     }
//     /* ---------------- AI BULLET HELPERS ---------------- */

//     get nextActionsList() {
//         const value = this.lead?.Next__c;
//         if (!value) return [];

//         return value
//             .split('.')
//             .map(item => item.trim())
//             .filter(item => item);
//     }

//     get conversionStrategyList() {
//         const value = this.lead?.Conversion_Strategy__c;
//         if (!value) return [];

//         return value
//             .split('.')
//             .map(item => item.trim())
//             .filter(item => item);
//     }

//     get missingParamsList() {
//         const value = this.missingParams;
//         if (!value) return [];

//         return value
//             .split(',')
//             .map(item => item.trim())
//             .filter(item => item);
//     }

// }