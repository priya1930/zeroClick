/**
 * Class Name      : OAuthTokenServiceTest
 * Author         : Chander Kant
 * Description     : Test class for OAuthTokenService. Covers refreshAccessToken
 *                    (missing refresh token, successful callout, failed callout),
 *                    saveAccessToken, and getValidAccessToken (found / not connected).
 */
@isTest
private class OAuthTokenServiceTest {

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
    // Helper to create / update the list custom setting record
    // ---------------------------------------------------------------
    private static Integration_Status__c createIntegrationStatus(
        String provider,
        String refreshToken,
        String accessToken
    ) {
        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        if (cs == null) {
            cs = new Integration_Status__c(Name = provider);
        }
        cs.Refresh_Token__c = refreshToken;
        cs.Access_Token__c = accessToken;
        upsert cs;
        return cs;
    }

    @isTest
    static void testRefreshAccessToken_NoRefreshToken_ThrowsException() {
        String provider = 'hubspot';
        // No Integration_Status__c record / no refresh token exists for this provider.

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
        createIntegrationStatus(provider, 'dummy-refresh-token', null);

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
        createIntegrationStatus(provider, 'dummy-refresh-token', null);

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
        createIntegrationStatus(provider, 'dummy-refresh-token', null);

        Test.startTest();
        OAuthTokenService.saveAccessToken(provider, 'savedAccessToken');
        Test.stopTest();

        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        System.assertEquals('savedAccessToken', cs.Access_Token__c);
        System.assertNotEquals(null, cs.Last_Connected_At__c);
    }

    @isTest
    static void testGetValidAccessToken_Success() {
        String provider = 'zoho';
        createIntegrationStatus(provider, 'dummy-refresh-token', 'existingAccessToken');

        Test.startTest();
        String token = OAuthTokenService.getValidAccessToken(provider);
        Test.stopTest();

        System.assertEquals('existingAccessToken', token);
    }

    @isTest
    static void testGetValidAccessToken_NotConnected_ThrowsException() {
        String provider = 'hubspot';
        // No Integration_Status__c record exists for this provider.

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