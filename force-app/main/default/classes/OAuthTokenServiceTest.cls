/**
 * Class Name      : OAuthTokenServiceTest
 * Author         : Chander Kant
 * Description     : Test class for OAuthTokenService. Covers refreshAccessToken
 *                    (missing refresh token, successful callout, failed callout),
 *                    saveAccessToken, saveTokens, and getValidAccessToken (found / not connected).
 *                    Tokens live in the protected CRM_OAuth_Token__c setting; status in Integration_Status__c.
 */
@isTest
private class OAuthTokenServiceTest {

    // ------------------------------------------------------------------
    // Long tokens (Monday issues ~290-character access tokens)
    // ------------------------------------------------------------------
    @isTest
    static void longAccessToken_isStoredAcrossFieldsAndReadBack() {
        String longAccess = 'a'.repeat(255) + 'b'.repeat(255) + 'c'.repeat(100);  // 610 characters
        String longRefresh = 'r'.repeat(300);

        OAuthTokenService.saveTokens('Monday', longAccess, longRefresh);

        System.assertEquals(longAccess, OAuthTokenService.getValidAccessToken('monday'));
        CRM_OAuth_Token__c row = CRM_OAuth_Token__c.getValues('monday');
        System.assertEquals(255, row.Access_Token__c.length());
        System.assertEquals(255, row.Access_Token_2__c.length());
        System.assertEquals(100, row.Access_Token_3__c.length());
        System.assertEquals(null, row.Access_Token_4__c);
        System.assertEquals(longRefresh, OAuthTokenService.refreshTokenOf(row));

        // A refreshed, shorter token clears the parts it no longer needs.
        OAuthTokenService.saveAccessToken('Monday', 'short-token');
        System.assertEquals('short-token', OAuthTokenService.getValidAccessToken('monday'));
        System.assertEquals(null, CRM_OAuth_Token__c.getValues('monday').Access_Token_2__c);
    }

    @isTest
    static void tooLongToken_isRejectedWithoutShowingIt() {
        String tooLong = 'x'.repeat(1021);
        try {
            OAuthTokenService.saveTokens('Monday', tooLong, null);
            System.assert(false, 'Expected an exception');
        } catch (CalloutException e) {
            System.assert(e.getMessage().contains('1021 characters'), e.getMessage());
            System.assert(!e.getMessage().contains('xxxx'), 'The token must not appear in the message');
        }
    }

    // ---------------------------------------------------------------
    // Mock HTTP response used to simulate the OAuth token endpoint
    // ---------------------------------------------------------------
    private class MockHttpResponse implements HttpCalloutMock {
        private Integer statusCode;
        private String responseBody;

        MockHttpResponse(Integer statusCode, String responseBody) {
            this.statusCode = statusCode;
            this.responseBody = responseBody;
        }

        public HttpResponse respond(HttpRequest req) {
            HttpResponse res = new HttpResponse();
            res.setStatusCode(statusCode);
            res.setBody(responseBody);
            return res;
        }
    }

    // ---------------------------------------------------------------
    // Helper: a connected CRM = a status record plus its stored tokens
    // ---------------------------------------------------------------
    private static void createConnection(
        String provider,
        String refreshToken,
        String accessToken
    ) {
        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        if (cs == null) {
            cs = new Integration_Status__c(Name = provider);
        }
        upsert cs;
        OAuthTokenService.saveTokens(provider, accessToken, refreshToken);
    }

    @isTest
    static void testRefreshAccessToken_NoRefreshToken_ThrowsException() {
        String provider = 'hubspot';
        // No tokens are stored for this provider.

        Boolean exceptionThrown = false;
        Test.startTest();
        try {
            OAuthTokenService.refreshAccessToken(provider);
        } catch (CalloutException e) {
            exceptionThrown = true;
            System.assert(
                e.getMessage().contains('No refresh token available'),
                'Unexpected exception message: ' + e.getMessage()
            );
        }
        Test.stopTest();

        System.assert(exceptionThrown, 'Expected a CalloutException when no refresh token exists');
    }

    @isTest
    static void testRefreshAccessToken_Success() {
        String provider = 'zoho';
        createConnection(provider, 'dummy-refresh-token', null);

        Test.setMock(HttpCalloutMock.class,new MockHttpResponse(200, '{"access_token":"newAccessToken123"}') );

        Test.startTest();
        OAuthTokenService.TokenResponse response = OAuthTokenService.refreshAccessToken(provider);
        Test.stopTest();

        System.assertNotEquals(null, response, 'Response should not be null');
        System.assertEquals('newAccessToken123', response.accessToken);
        System.assertEquals('dummy-refresh-token', response.refreshToken);
        System.assertNotEquals(null, response.issuedAt);
    }

    @isTest
    static void testRefreshAccessToken_CalloutFailure() {
        String provider = 'zoho';
        createConnection(provider, 'dummy-refresh-token', null);

        Test.setMock(HttpCalloutMock.class, new MockHttpResponse(400, 'Bad Request'));

        Boolean exceptionThrown = false;
        Test.startTest();
        try {
            OAuthTokenService.refreshAccessToken(provider);
        } catch (CalloutException e) {
            exceptionThrown = true;
            System.assert(
                e.getMessage().contains('Refresh token failed'),
                'Unexpected exception message: ' + e.getMessage()
            );
        }
        Test.stopTest();

        System.assert(exceptionThrown, 'Expected a CalloutException when callout does not return 200');
    }

    @isTest
    static void testSaveAccessToken() {
        String provider = 'zoho';
        createConnection(provider, 'dummy-refresh-token', null);

        Test.startTest();
        OAuthTokenService.saveAccessToken(provider, 'savedAccessToken');
        Test.stopTest();

        System.assertEquals('savedAccessToken', OAuthTokenService.getValidAccessToken(provider));
        System.assertEquals('dummy-refresh-token', CRM_OAuth_Token__c.getValues(provider).Refresh_Token__c,
            'Saving a new access token must keep the refresh token');
        System.assertNotEquals(null, Integration_Status__c.getInstance(provider).Last_Connected_At__c);
    }

    @isTest
    static void testSaveAccessToken_WithoutStatusRecord() {
        Test.startTest();
        OAuthTokenService.saveAccessToken('monday', 'tokenWithoutStatus');
        Test.stopTest();

        System.assertEquals('tokenWithoutStatus', OAuthTokenService.getValidAccessToken('monday'));
    }

    @isTest
    static void testGetValidAccessToken_Success() {
        String provider = 'zoho';
        createConnection(provider, 'dummy-refresh-token', 'existingAccessToken');

        Test.startTest();
        String token = OAuthTokenService.getValidAccessToken(provider);
        Test.stopTest();

        System.assertEquals('existingAccessToken', token);
    }

    @isTest
    static void testGetValidAccessToken_IgnoresProviderCase() {
        OAuthTokenService.saveTokens('HubSpot', 'caseToken', 'caseRefresh');

        Test.startTest();
        String token = OAuthTokenService.getValidAccessToken('hubspot');
        Test.stopTest();

        System.assertEquals('caseToken', token);
        System.assertEquals(1, [SELECT COUNT() FROM CRM_OAuth_Token__c], 'One row per provider');
    }

    @isTest
    static void testDeleteTokens() {
        createConnection('zoho', 'dummy-refresh-token', 'existingAccessToken');

        Test.startTest();
        OAuthTokenService.deleteTokens('Zoho');
        OAuthTokenService.deleteTokens('never-connected'); // must not fail
        Test.stopTest();

        System.assertEquals(0, [SELECT COUNT() FROM CRM_OAuth_Token__c]);
    }

    @isTest
    static void testGetValidAccessToken_NotConnected_ThrowsException() {
        String provider = 'hubspot';
        // No tokens are stored for this provider.

        Boolean exceptionThrown = false;
        Test.startTest();
        try {
            OAuthTokenService.getValidAccessToken(provider);
        } catch (CalloutException e) {
            exceptionThrown = true;
            System.assert(
                e.getMessage().contains('CRM not connected'),
                'Unexpected exception message: ' + e.getMessage()
            );
        }
        Test.stopTest();

        System.assert(exceptionThrown, 'Expected a CalloutException when provider is not connected');
    }
}