/**
 *
 * Class Name      : OAuthProviderConfigTest
 * Author          : Chander kant
 * Created Date    : July 24, 2026
 *  
 */
@isTest
public class OAuthProviderConfigTest {
   @isTest
    static void testGet_ExistingProvider_ReturnsPopulatedProvider() {
        List<OAuth_Provider_Config__mdt> existing = [
            SELECT DeveloperName,
                   Auth_URL__c,
                   Token_URL__c,
                   Client_Id__c,
                   Client_Secret__c,
                   Scope__c,
                   Redirect_Path__c
            FROM OAuth_Provider_Config__mdt
            LIMIT 1
        ];

        if (existing.isEmpty()) {
            return;
        }

        OAuth_Provider_Config__mdt expected = existing[0];

        Test.startTest();
        OAuthProviderConfig.Provider p = OAuthProviderConfig.get(expected.DeveloperName);
        Test.stopTest();

        System.assertNotEquals(null, p, 'Provider should be returned for a configured DeveloperName');
        System.assertEquals(expected.Auth_URL__c, p.authUrl);
        System.assertEquals(expected.Token_URL__c, p.tokenUrl);
        System.assertEquals(expected.Client_Id__c, p.clientId);
        System.assertEquals(expected.Client_Secret__c, p.clientSecret);
        System.assertEquals(expected.Scope__c, p.scope);
        System.assertEquals(expected.Redirect_Path__c, p.redirectPath);
    }

    @isTest
    static void testGet_MixedCaseKey_StillMatches() {
        List<OAuth_Provider_Config__mdt> existing = [
            SELECT DeveloperName
            FROM OAuth_Provider_Config__mdt
            LIMIT 1
        ];

        if (existing.isEmpty()) {
            return;
        }

        String mixedCaseKey = existing[0].DeveloperName.toUpperCase();

        Test.startTest();
        OAuthProviderConfig.Provider p = OAuthProviderConfig.get(mixedCaseKey);
        Test.stopTest();

        System.assertNotEquals(null, p, 'Lookup should succeed regardless of input casing');
    }

    // ------------------------------------------------------------------
    // 3. Provider not configured -> CalloutException
    // ------------------------------------------------------------------
    @isTest
    static void testGet_UnknownProvider_ThrowsCalloutException() {
        String bogusKey = 'definitely_not_a_real_provider_' + String.valueOf(Crypto.getRandomInteger());

        Boolean exceptionThrown = false;

        Test.startTest();
        try {
            OAuthProviderConfig.get(bogusKey);
        } catch (CalloutException ex) {
            exceptionThrown = true;
            System.assert(ex.getMessage().contains('OAuth provider not configured'),
                'Exception message should indicate the provider is not configured');
            System.assert(ex.getMessage().contains(bogusKey.toLowerCase()),
                'Exception message should echo back the (lowercased) provider key');
        }
        Test.stopTest();

        System.assertEquals(true, exceptionThrown, 'Expected a CalloutException for an unconfigured provider');
    }

    // ------------------------------------------------------------------
    // 4. Callback address = ZeroClickOAuthCallback page in this org
    // ------------------------------------------------------------------
    @isTest
    static void testCallbackUrl_PointsToCallbackPageInThisOrg() {
        String url = OAuthProviderConfig.callbackUrl();

        System.assertEquals(
            'https://' + DomainCreator.getVisualforceHostname(null) + Page.ZeroClickOAuthCallback.getUrl(),
            url);
    }
}