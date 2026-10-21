public with sharing class ZeroClickIntegrationsHandler {

    /* ===============================
       INTEGRATION CONFIG FROM CMT
       =============================== */
    @AuraEnabled(cacheable=false)
    public static List<IntegrationDTO> getEnabledIntegrations() {
        List<IntegrationDTO> result = new List<IntegrationDTO>();

        List<OAuth_Provider_Config__mdt> configs = [SELECT  Provider__c,
                    MasterLabel,
                    Auth_URL__c,
                    Client_Id__c,
                    Client_Secret__c,
                    Redirect_Path__c,
                    Scope__c,
                    Token_URL__c,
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
       OAUTH REDIRECT (UNCHANGED)
       =============================== */
    @AuraEnabled
    public static String getAuthRedirectUrl(String provider) {

        OAuthProviderConfig.Provider cfg = OAuthProviderConfig.get(provider);

        String redirectUri = System.Label.Integration_App_Settings + cfg.redirectPath;
        String state = provider + ':' + Crypto.getRandomLong();

        return cfg.authUrl
            + '?client_id=' + EncodingUtil.urlEncode(cfg.clientId, 'UTF-8')
            + '&redirect_uri=' + EncodingUtil.urlEncode(redirectUri, 'UTF-8')
            + '&scope=' + EncodingUtil.urlEncode(cfg.scope, 'UTF-8')
            + '&state=' + state
            + '&response_type=code'
            + '&prompt=consent';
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
       DISCONNECT (UNCHANGED)
       =============================== */
    @AuraEnabled
    public static void disconnectIntegration(String provider) {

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