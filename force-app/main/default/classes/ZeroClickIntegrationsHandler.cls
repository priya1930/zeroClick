public with sharing class ZeroClickIntegrationsHandler {

    /* ===============================
       INTEGRATION CONFIG FROM CMT
       =============================== */
    @AuraEnabled(cacheable=false)
    public static List<IntegrationDTO> getEnabledIntegrations() {
        List<IntegrationDTO> result = new List<IntegrationDTO>();

        // Only display fields are read here; the client secret is never loaded for the UI.
        List<OAuth_Provider_Config__mdt> configs = [SELECT  Provider__c,
                    MasterLabel,
                    Is_Visible__c
            FROM    OAuth_Provider_Config__mdt
            WHERE   Is_Visible__c = TRUE
        ];

        Map<String, Integration_Status__c> statusMap = new Map<String, Integration_Status__c>();
        for (Integration_Status__c cs : [ SELECT Name, Is_Connected__c FROM   Integration_Status__c]) {
            statusMap.put(cs.Name.toLowerCase(), cs);
        }

        for (OAuth_Provider_Config__mdt cfg : configs) {
            String providerId = cfg.Provider__c.toLowerCase();

            Integration_Status__c cs  = statusMap.get(providerId);
            Boolean isConnected       = cs != null && cs.Is_Connected__c;

            IntegrationDTO dto  = new IntegrationDTO();
            dto.id              = cfg.Provider__c;
            dto.name            = cfg.MasterLabel;
            dto.logo            = '/resource/' + cfg.Provider__c;
            dto.connected       = isConnected;
            result.add(dto);
        }

        return result;
    }

    /* ===============================
       OAUTH REDIRECT
       The CRM sends the user back to the ZeroClickOAuthCallback page in this org,
       with a signed one-time state that the page checks.
       =============================== */
    @AuraEnabled
    public static String getAuthRedirectUrl(String provider) {

        OAuthProviderConfig.Provider cfg = OAuthProviderConfig.get(provider);

        String redirectUri = OAuthProviderConfig.callbackUrl();
        String state = GenericOAuthCallback.createState(provider);

        String scope = scopeFor(provider, cfg.scope);
        String url = cfg.authUrl
            + '?client_id=' + EncodingUtil.urlEncode(cfg.clientId, 'UTF-8')
            + '&redirect_uri=' + EncodingUtil.urlEncode(redirectUri, 'UTF-8')
            // Spaces as %20: some providers read "+" literally.
            + (String.isBlank(scope) ? '' : '&scope=' + EncodingUtil.urlEncode(scope, 'UTF-8').replace('+', '%20'))
            + '&state=' + EncodingUtil.urlEncode(state, 'UTF-8')
            + '&response_type=code'
            + '&prompt=consent';
        // Zoho only issues a refresh token for offline access; without it the connection ends after an hour.
        if (provider != null && provider.equalsIgnoreCase('zoho')) url += '&access_type=offline';
        return url;
    }

    /**
     * Scopes sent on the Connect link.
     *  - Monday: none. Monday then grants exactly the scopes enabled on the Monday app, so the
     *    login can never fail with "invalid_scope" (it does whenever a requested scope is not
     *    enabled on the app). The callback page checks the granted scopes and explains what to
     *    enable when write access is missing.
     *  - Zoho: the configured scopes plus the ones the sync needs (modules + settings), comma-separated.
     *  - Others: as configured.
     */
    @TestVisible
    private static String scopeFor(String provider, String configured) {
        String key = provider == null ? '' : provider.trim().toLowerCase();
        if (key == 'monday') return '';
        List<String> required = key == 'zoho' ? new List<String>{ 'ZohoCRM.modules.ALL', 'ZohoCRM.settings.ALL' }
            : new List<String>();
        String separator = key == 'zoho' ? ',' : ' ';

        List<String> scopes = new List<String>();
        Set<String> seen = new Set<String>();
        for (String part : (configured == null ? '' : configured).split('[,\\s]+')) {
            if (String.isNotBlank(part) && seen.add(part.toLowerCase())) scopes.add(part);
        }
        for (String scope : required) {
            if (seen.add(scope.toLowerCase())) scopes.add(scope);
        }
        return String.join(scopes, separator);
    }

    /* ===============================
       READ CONNECTION STATUS (UNCHANGED)
       =============================== */
    @AuraEnabled(cacheable=true)
    public static Boolean isIntegrationConnected(String provider) {
        Map<String, Integration_Status__c> statusMap = new Map<String, Integration_Status__c>();
        for (Integration_Status__c cs : [SELECT Name, Is_Connected__c FROM Integration_Status__c]) {
            statusMap.put(cs.Name.toLowerCase(), cs);
        }
        Integration_Status__c cs = statusMap.get(provider.toLowerCase());
        return cs != null && cs.Is_Connected__c;
    }

    /* ===============================
       DISCONNECT
       Deletes the stored tokens and marks the CRM as disconnected.
       =============================== */
    @AuraEnabled
    public static void disconnectIntegration(String provider) {

        OAuthTokenService.deleteTokens(provider);

        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        
     	 if (cs == null) {
            // getInstance() is case-sensitive; fall back to a case-insensitive SOQL lookup
            List<Integration_Status__c> matches = [ SELECT Id, Name, Is_Connected__c FROM Integration_Status__c WHERE Name = :provider LIMIT 1 ];
            if (!matches.isEmpty()) {
                cs = matches[0];
            }
        }   

        System.debug('::debug line 86 :: ' + cs );
        if (cs == null) {
            return;
        }
        cs.Is_Connected__c = false;
        upsert cs;
    }

    /* ===============================
       DTO
       =============================== */
    public class IntegrationDTO {
        @AuraEnabled public String  id;
        @AuraEnabled public String  name;
        @AuraEnabled public String  logo;
        @AuraEnabled public Boolean connected;
    }
}