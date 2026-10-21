/**
 *
 * Class Name      : GenericOAuthCallbackTest
 * Author          : Chander kant
 * Created Date    : July 24, 2026
 *  
 */
@isTest
private class GenericOAuthCallbackTest {

    // ------------------------------------------------------------------
    // Mock for the outbound token-exchange HTTP callout
    // ------------------------------------------------------------------
    private class TokenExchangeMock implements HttpCalloutMock {
        Integer statusCode;
        String body;

        TokenExchangeMock(Integer statusCode, String body) {
            this.statusCode = statusCode;
            this.body = body;
        }

        public HttpResponse respond(HttpRequest req) {
            HttpResponse res = new HttpResponse();
            res.setStatusCode(statusCode);
            res.setBody(body);
            res.setHeader('Content-Type', 'application/json');
            return res;
        }
    }

    // ------------------------------------------------------------------
    // Helper to build a RestRequest that mimics /oauth/callback/{provider}
    // ------------------------------------------------------------------
    private static RestRequest buildRequest(String provider, String code) {
        RestRequest req = new RestRequest();
        req.requestURI = '/services/apexrest/oauth/callback/' + provider;
        req.httpMethod = 'GET';
        if (code != null) {
            req.params.put('code', code);
        }
        return req;
    }

    // Change this if 'zoho' isn't a key configured in OAuthProviderConfig
    private static final String PROVIDER = 'zoho';

    // ------------------------------------------------------------------
    // 1. Blank code -> 400, exchangeToken never invoked
    // ------------------------------------------------------------------
    @isTest
    static void testHandleCallback_BlankCode_Returns400() {
        RestContext.request = buildRequest(PROVIDER, null);
        RestContext.response = new RestResponse();

        Test.startTest();
        GenericOAuthCallback.handleCallback();
        Test.stopTest();

        System.assertEquals(400, RestContext.response.statusCode,
            'Expected 400 when no code param is supplied');
    }

    // ------------------------------------------------------------------
    // 2. Happy path, no existing Integration_Status__c record -> insert
    // ------------------------------------------------------------------
    @isTest
    static void testHandleCallback_Success_InsertsNewRecord() {
        RestContext.request = buildRequest(PROVIDER, 'authcode123');
        RestContext.response = new RestResponse();

        Test.setMock(
            HttpCalloutMock.class,
            new TokenExchangeMock(200, '{"access_token":"acc123","refresh_token":"ref123"}')
        );

        Test.startTest();
        GenericOAuthCallback.handleCallback();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        String body = RestContext.response.responseBody.toString();
        System.assert(body.contains('window.opener.postMessage'), 'Response should contain postMessage script');
        System.assert(body.contains(PROVIDER), 'Response should echo provider name');

        Integration_Status__c cs = Integration_Status__c.getInstance(PROVIDER);
        System.assertNotEquals(null, cs, 'Custom setting record should have been created');
        System.assertEquals(true, cs.Is_Connected__c);
        System.assertEquals('acc123', cs.Access_Token__c);
        System.assertEquals('ref123', cs.Refresh_Token__c);
        System.assertNotEquals(null, cs.Last_Connected_At__c);
    }

    // ------------------------------------------------------------------
    // 3. Happy path, existing record -> update via upsert
    // ------------------------------------------------------------------
    @isTest
    static void testHandleCallback_Success_UpdatesExistingRecord() {
        Integration_Status__c existing = new Integration_Status__c();
        existing.Name = PROVIDER;
        existing.Provider__c = PROVIDER;
        existing.Is_Connected__c = false;
        insert existing;

        RestContext.request = buildRequest(PROVIDER, 'authcode456');
        RestContext.response = new RestResponse();

        Test.setMock(
            HttpCalloutMock.class,
            new TokenExchangeMock(200, '{"access_token":"acc456","refresh_token":"ref456"}')
        );

        Test.startTest();
        GenericOAuthCallback.handleCallback();
        Test.stopTest();

        Integration_Status__c updated = Integration_Status__c.getInstance(PROVIDER);
        System.assertEquals(true, updated.Is_Connected__c);
        System.assertEquals('acc456', updated.Access_Token__c);
        System.assertEquals('ref456', updated.Refresh_Token__c);
    }

    // ------------------------------------------------------------------
    // 4. Token endpoint returns non-200 -> CalloutException surfaces
    // ------------------------------------------------------------------
    @isTest
    static void testExchangeToken_NonSuccessStatus_ThrowsCalloutException() {
        RestContext.request = buildRequest(PROVIDER, 'badcode');
        RestContext.response = new RestResponse();

        Test.setMock(
            HttpCalloutMock.class,
            new TokenExchangeMock(400, '{"error":"invalid_grant"}')
        );

        Boolean exceptionThrown = false;

        Test.startTest();
        try {
            GenericOAuthCallback.handleCallback();
        } catch (CalloutException ex) {
            exceptionThrown = true;
            System.assert(ex.getMessage().contains('Token exchange failed'),
                'Exception message should mention token exchange failure');
        }
        Test.stopTest();

        System.assertEquals(true, exceptionThrown, 'Expected a CalloutException on non-200 response');
    }

    // ------------------------------------------------------------------
    // 5. Token endpoint returns 200 but no access_token -> CalloutException
    // ------------------------------------------------------------------
    @isTest
    static void testExchangeToken_MissingAccessToken_ThrowsCalloutException() {
        RestContext.request = buildRequest(PROVIDER, 'somecode');
        RestContext.response = new RestResponse();

        Test.setMock(
            HttpCalloutMock.class,
            new TokenExchangeMock(200, '{"refresh_token":"ref789"}')
        );

        Boolean exceptionThrown = false;

        Test.startTest();
        try {
            GenericOAuthCallback.handleCallback();
        } catch (CalloutException ex) {
            exceptionThrown = true;
            System.assert(ex.getMessage().contains('No access token returned'),
                'Exception message should mention missing access token');
        }
        Test.stopTest();

        System.assertEquals(true, exceptionThrown, 'Expected a CalloutException when access_token is absent');
    }
}