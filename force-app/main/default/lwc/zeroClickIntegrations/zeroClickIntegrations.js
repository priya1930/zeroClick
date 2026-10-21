import { LightningElement, track } from 'lwc';
import getAuthRedirectUrl        from '@salesforce/apex/ZeroClickIntegrationsHandler.getAuthRedirectUrl';
import disconnectIntegration     from '@salesforce/apex/ZeroClickIntegrationsHandler.disconnectIntegration';
import getEnabledIntegrations    from '@salesforce/apex/ZeroClickIntegrationsHandler.getEnabledIntegrations';

export default class ZeroClickIntegrations extends LightningElement {

    @track isLoading             = false;
    @track showApps              = true;
    @track showCrmConfigurations = false;
    @track selectedCrm;
    @track isInitialLoading      = true;
    @track integrations          = [];

    get hasNoIntegrations() {
        return !this.isInitialLoading && this.integrations.length === 0;
    }

    /* =========================
       CONNECTED CALLBACK
       ========================= */
    connectedCallback() {
        window.addEventListener(
            'message',
            this.handleOAuthSuccess.bind(this)
        );
        this.restoreIntegrationState();
        // ❌ Removed: setTimeout that hid spinner independently of Apex response
    }

    /* =========================
       RESTORE STATE FROM APEX
       ========================= */
    async restoreIntegrationState() {
        // ✅ isInitialLoading is now controlled here — not by a blind setTimeout
        this.isInitialLoading = true;
        try {
            const data = await getEnabledIntegrations();
            this.integrations          = data;
            this.showApps              = true;
            this.showCrmConfigurations = false;
        } catch (e) {
            console.error('Restore integration state failed', e);
        } finally {
            // ✅ Spinner hides only AFTER Apex responds — never before
            this.isInitialLoading = false;
        }
    }

    /* =========================
       OAUTH SUCCESS HANDLER
       ========================= */
    handleOAuthSuccess(event) {
        if (event.data?.status === 'connected' && event.data?.provider) {
            this.isLoading   = true;
            this.selectedCrm = event.data.provider;

            setTimeout(async () => {
                // ✅ Re-fetch from Apex so persisted connected status is reflected
                // instead of relying on in-memory state that resets on refresh
                await this.restoreIntegrationState();
                this.isLoading             = false;
                this.showApps              = false;
                this.showCrmConfigurations = true;
            }, 1500);
        }
    }

    /* =========================
       CONNECT
       ========================= */
    async handleConnect(event) {
        event.stopPropagation();

        const provider   = event.currentTarget.dataset.provider;
        this.selectedCrm = provider;
        console.log('provider and selectedCRM::', provider + ' ' + this.selectedCrm);

        try {
            const redirectUrl = await getAuthRedirectUrl({ provider });
            console.log('redirectUrl::', redirectUrl);
            window.open(redirectUrl, '_blank');
        } catch (e) {
            console.error(e);
        }
    }

    /* =========================
       RECONNECT (UNCHANGED)
       ========================= */
    async handleReconnect(event) {
        const crm      = event.detail.crmType;
        this.isLoading = true;

        try {
            const redirectUrl = await getAuthRedirectUrl({ provider: crm });
            window.open(redirectUrl, '_blank');
        } catch (e) {
            console.error(e);
        } finally {
            this.isLoading = false;
        }
    }

    /* =========================
       DISCONNECT (PERSISTED)
       ========================= */
    async handleDisconnect(event) {
        const crm = event.detail.crmType;

        if (!confirm(`Disconnect ${crm.toUpperCase()} integration?`)) {
            return;
        }

        this.isLoading = true;

        try {
            await disconnectIntegration({ provider: crm });

            this.integrations = this.integrations.map(intg => {
                if (intg.id === crm) {
                    return { ...intg, connected: false };
                }
                return intg;
            });

        } catch (e) {
            console.error('Disconnect failed', e);
        } finally {
            this.isLoading             = false;
            this.showCrmConfigurations = false;
            this.showApps              = true;
            this.selectedCrm           = null;
        }
    }

    /* =========================
       Save (Configuration)
       ========================= */
    handleSaveConfiguration(event) {
        const crm = event.detail.crmType;
        this.markAsConnected(crm);
        this.showCrmConfigurations = false;
        this.showApps              = true;
    }

    markAsConnected(provider) {
        this.integrations = this.integrations.map(intg => {
            if (intg.id === provider) {
                return { ...intg, connected: true };
            }
            return intg;
        });
    }

    /* =========================
       Connected Card Click Logic
       ========================= */
    handleCardClick(event) {
        const provider    = event.currentTarget.dataset.provider;
        const integration = this.integrations.find(intg => intg.id === provider);

        if (integration?.connected) {
            this.selectedCrm           = provider;
            this.showApps              = false;
            this.showCrmConfigurations = true;
        }
    }

    handleBackToApps() {
        this.showCrmConfigurations = false;
        this.showApps              = true;
        this.selectedCrm           = null;
    }
}