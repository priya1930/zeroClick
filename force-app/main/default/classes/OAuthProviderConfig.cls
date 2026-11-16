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

    /**
     * Address a CRM sends the user back to after they approve ZeroClick: the ZeroClickOAuthCallback
     * page in THIS org. Used for both the login link and the token exchange, so they always match.
     * It must be registered as a redirect URL in each CRM app (HubSpot: Auth > Redirect URLs).
     * Works in a managed package too: the namespace is taken from this class's name.
     */
    public static String callbackUrl() {
        String className = OAuthProviderConfig.class.getName();
        String namespace = className.contains('.') ? className.substringBefore('.') : null;
        return 'https://' + DomainCreator.getVisualforceHostname(namespace)
            + Page.ZeroClickOAuthCallback.getUrl();
    }
}