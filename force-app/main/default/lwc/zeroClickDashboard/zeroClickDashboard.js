import { LightningElement, track } from 'lwc';
import { weatherIcons } from 'c/constants';

export default class ZeroClickDashboard extends LightningElement {
    @track menuItems = [];
    @track theme = 'light';
    isLeadsActive = true;
    isSettingsActive = false;
    isProfileActive = false;
    isShowKanban = false;
    isNotes = false;
    isCSVActive = false;
    isIntegrationsActive = false;
    @track isLoading = false;



    connectedCallback() {
        const savedTheme = localStorage.getItem('zc_theme');
        if (savedTheme) this.theme = savedTheme;

        const saved = localStorage.getItem('recentLeadSearches');
        this.recentSearches = saved ? JSON.parse(saved) : [];

    }

    /* --------------- HOVER CARD (Name cell only) --------------- */
    // handleSwitch(event) {
    //     this.showKanban = event.target.checked;
    //     console.log('OUTPUT :27:',this.showKanban);
    //     console.log('Toggle active:', this.isActive);
    // }

    toggleTheme() {
        this.theme = this.theme === 'dark' ? 'light' : 'dark';
        localStorage.setItem('zc_theme', this.theme);
    }

    
    get themeIcon() {
         return this.theme === 'dark' ? weatherIcons.sun : weatherIcons.moon;
    }
    
    renderedCallback() {
        const iconContainer = this.template.querySelector('.theme-icon');
        if (iconContainer) {
            iconContainer.innerHTML = this.themeIcon;
        }
    }
    get themeClass() {
        return this.theme === 'dark' ? 'dashboard dark-theme' : 'dashboard light-theme';
    }
    
    showLoader() {
        this.isLoading = true;
        setTimeout(() => {
            this.isLoading = false;
        }, 600); // Smooth UX delay
    }
   handleMessageFromChild(event) {
    const message = event.detail;
    console.log("handle messages from child",message); 
      this.isLeadsActive = message
}

    handleMenuChange(event) {
        this.showLoader();
        const selected = event.detail.selected;
        console.log('Parent received menu change:', selected);
        this.isProfileActive = selected === 'Profile';
        this.isLeadsActive = selected === 'Leads';
        this.isSettingsActive = selected === 'Settings';
        this.isCSVActive = selected === 'CSV Upload';
        this.isNotes = selected === 'Sticky Notes';
        this.isShowKanban = selected === 'Kanban View';
        this.isIntegrationsActive = selected === 'Integrations';
    }
}