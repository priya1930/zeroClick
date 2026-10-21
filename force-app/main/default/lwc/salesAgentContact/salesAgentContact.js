import { LightningElement, api } from 'lwc';

export default class ContactTab extends LightningElement {
    @api contactInfo ;

    currentTime = '';

    get safeContactInfo() {
        return this.contactInfo || {};
    }
    connectedCallback() {
        this.updateTime();
        // Update time every minute
        this.timeInterval = setInterval(() => {
            this.updateTime();
        }, 60000);
    }

    disconnectedCallback() {
        if (this.timeInterval) {
            clearInterval(this.timeInterval);
        }
    }

    updateTime() {
        const now = new Date();
        const hours = now.getHours();
        const minutes = now.getMinutes();
        
        // Format time as HH:MM
        const formattedHours = hours.toString().padStart(2, '0');
        const formattedMinutes = minutes.toString().padStart(2, '0');
        this.currentTime = `${formattedHours}:${formattedMinutes}`;
    }

    get emailLink() {
        return `mailto:${this.contactInfo.email}`;
    }

    get chatLink() {
        return `mailto:${this.contactInfo.chat}`;
    }

    // Handle contact item clicks
    handleEmailClick() {
        this.dispatchEvent(new CustomEvent('emailclick', {
            detail: { email: this.contactInfo.email }
        }));
    }

    handleChatClick() {
        this.dispatchEvent(new CustomEvent('chatclick', {
            detail: { chat: this.contactInfo.chat }
        }));
    }
}