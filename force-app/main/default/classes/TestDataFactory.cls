/**
 * Test data for the CRM integration tests.
 *
 * Nov 16, 2026: tokens are now read only from the protected CRM_OAuth_Token__c setting
 * (OAuthTokenService), so each connected CRM also gets its tokens stored there. The old
 * Access_Token__c / Refresh_Token__c values on Integration_Status__c are kept for older tests.
 */
@isTest
public class TestDataFactory{

    @isTest
    public static void setupCustomSettingTestData1(){
        connect('hubspot', 'asdfghjkl', 'refresh-asdfghjkl');
    }

    @isTest
    public static void setupCustomSettingTestData2(){
        connect('monday', 'qwertyuiop', null);
    }

    @isTest
    public static void setupCustomSettingTestData3(){
        connect('zoho', 'zxcvbnm', null);
    }

    @isTest
    public static void setupCustomSettingTestData4(){
        connect('unknown_crm', 'randomwords', null);
    }

    /** Marks the CRM connected and stores its tokens where OAuthTokenService reads them. */
    private static void connect(String provider, String accessToken, String refreshToken) {
        insert new Integration_Status__c(
            Name = provider,
            Is_Connected__c = true,
            Access_Token__c = accessToken,
            Refresh_Token__c = refreshToken
        );
        OAuthTokenService.saveTokens(provider, accessToken, refreshToken);
    }
}
