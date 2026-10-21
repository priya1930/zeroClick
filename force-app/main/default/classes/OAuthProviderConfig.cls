public with sharing class OAuthProviderConfig {

    public class Provider {
        public String authUrl;
        public String tokenUrl;
        public String clientId;
        public String clientSecret;
        public String scope;
        public String redirectPath;
    }

    public static Provider get(String providerKey) {

        providerKey = providerKey.toLowerCase();

        List<OAuth_Provider_Config__mdt> cfgList = [
            SELECT Auth_URL__c,
                   Token_URL__c,
                   Client_Id__c,
                   Client_Secret__c,
                   Scope__c,
                   Redirect_Path__c
            FROM OAuth_Provider_Config__mdt
            WHERE DeveloperName = :providerKey
            LIMIT 1
        ];

        if (cfgList.isEmpty()) {
            throw new CalloutException( 'OAuth provider not configured: ' + providerKey  );
        }

        OAuth_Provider_Config__mdt cfg = cfgList[0];

        Provider p = new Provider();
        p.authUrl = cfg.Auth_URL__c;
        p.tokenUrl = cfg.Token_URL__c;
        p.clientId = cfg.Client_Id__c;
        p.clientSecret = cfg.Client_Secret__c;
        p.scope = cfg.Scope__c;
        p.redirectPath = cfg.Redirect_Path__c;

        return p;
    }
}