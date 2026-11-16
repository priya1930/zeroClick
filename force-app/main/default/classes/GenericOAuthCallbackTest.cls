/**
 *
 * Class Name      : GenericOAuthCallbackTest
 * Author          : Chander kant
 * Created Date    : July 24, 2026
 * Description     : Tests the ZeroClickOAuthCallback page controller: signed state checks,
 *                   token exchange, connection status and error handling.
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

    // Must be a provider configured in OAuth_Provider_Config__mdt
    private static final String PROVIDER = 'zoho';

    /** Opens the callback page with the given URL parameters and runs its page action. */
    private static GenericOAuthCallback openPage(Map<String, String> params) {
        PageReference page = Page.ZeroClickOAuthCallback;
        page.getParameters().putAll(params);
        Test.setCurrentPage(page);
        GenericOAuthCallback ctrl = new GenericOAuthCallback();
        ctrl.handleCallback();
        return ctrl;
    }

    // ------------------------------------------------------------------
    // Page opened directly -> shows the address to register in the CRM app
    // ------------------------------------------------------------------
    @isTest
    static void openedDirectly_showsCallbackAddress() {
        GenericOAuthCallback ctrl = openPage(new Map<String, String>());

        System.assertEquals(false, ctrl.isCallback);
        System.assertEquals(OAuthProviderConfig.callbackUrl(), ctrl.callbackUrl);
        System.assert(ctrl.targetOrigin.startsWith('https://'), 'Message target must be this org');
        System.assertEquals(0, [SELECT COUNT() FROM CRM_OAuth_Token__c]);
    }

    // ------------------------------------------------------------------
    // Happy path, no existing status record -> created, tokens stored
    // ------------------------------------------------------------------
    @isTest
    static void success_createsStatusAndStoresTokens() {
        Test.setMock(HttpCalloutMock.class,
            new TokenExchangeMock(200, '{"access_token":"acc123","refresh_token":"ref123"}'));

        Test.startTest();
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'code' => 'authcode123',
            'state' => GenericOAuthCallback.createState('Zoho')
        });
        Test.stopTest();

        System.assertEquals(true, ctrl.isCallback);
        System.assertEquals(true, ctrl.success, ctrl.message);
        System.assertEquals(PROVIDER, ctrl.provider);

        Integration_Status__c cs = Integration_Status__c.getInstance(PROVIDER);
        System.assertNotEquals(null, cs, 'Status record should have been created');
        System.assertEquals(true, cs.Is_Connected__c);
        System.assertNotEquals(null, cs.Last_Connected_At__c);

        // Tokens are stored in the protected token setting, not on the status record
        System.assertEquals('acc123', OAuthTokenService.getValidAccessToken(PROVIDER));
        System.assertEquals('ref123', CRM_OAuth_Token__c.getValues(PROVIDER).Refresh_Token__c);
    }

    // ------------------------------------------------------------------
    // Monday: connected, but the app does not allow writing to boards -> warning
    // ------------------------------------------------------------------
    @isTest
    static void monday_withoutWriteScope_connectsWithWarning() {
        Test.setMock(HttpCalloutMock.class,
            new TokenExchangeMock(200, '{"access_token":"mon123","token_type":"Bearer","scope":"me:read boards:read"}'));

        Test.startTest();
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'code' => 'authcode123',
            'state' => GenericOAuthCallback.createState('Monday')
        });
        Test.stopTest();

        System.assertEquals(true, ctrl.success, ctrl.message);
        System.assert(ctrl.warning.contains('boards:write'), ctrl.warning);
        System.assert(!ctrl.warning.contains('boards:read'), 'boards:read was granted: ' + ctrl.warning);
        System.assertEquals('mon123', OAuthTokenService.getValidAccessToken('monday'));
    }

    @isTest
    static void monday_longToken_connects() {
        // Monday access tokens are JWTs of about 290 characters (longer than one text field).
        String jwt = 'eyJhbGciOiJIUzI1NiJ9.' + 'p'.repeat(250) + '.signature';
        Test.setMock(HttpCalloutMock.class, new TokenExchangeMock(200,
            '{"access_token":"' + jwt + '","token_type":"Bearer","scope":"me:read boards:read boards:write"}'));

        Test.startTest();
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'code' => 'authcode123',
            'state' => GenericOAuthCallback.createState('Monday')
        });
        Test.stopTest();

        System.assertEquals(true, ctrl.success, ctrl.message);
        System.assertEquals('', ctrl.warning);
        System.assertEquals(jwt, OAuthTokenService.getValidAccessToken('monday'));
    }

    @isTest
    static void monday_withWriteScope_hasNoWarning() {
        System.assertEquals('', GenericOAuthCallback.grantedScopeWarning('Monday', 'me:read boards:read boards:write'));
        System.assertEquals('', GenericOAuthCallback.grantedScopeWarning('Zoho', 'ZohoCRM.modules.ALL'));
        System.assertEquals('', GenericOAuthCallback.grantedScopeWarning('Monday', null));
        System.assert(GenericOAuthCallback.grantedScopeWarning('monday', 'me:read').contains('boards:read and boards:write'));
    }

    @isTest
    static void invalidScope_explainsWhatToDo() {
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'error' => 'invalid_scope',
            'error_description' => 'Invalid scope param',
            'state' => GenericOAuthCallback.createState('Monday')
        });
        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('developer console'), ctrl.message);
    }

    // ------------------------------------------------------------------
    // Happy path, existing record -> updated, not duplicated
    // ------------------------------------------------------------------
    @isTest
    static void success_updatesExistingStatusRecord() {
        insert new Integration_Status__c(Name = PROVIDER, Provider__c = PROVIDER, Is_Connected__c = false);
        OAuthTokenService.saveTokens(PROVIDER, 'oldAccess', 'oldRefresh');

        Test.setMock(HttpCalloutMock.class,
            new TokenExchangeMock(200, '{"access_token":"acc456","refresh_token":"ref456"}'));

        Test.startTest();
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'code' => 'authcode456',
            'state' => GenericOAuthCallback.createState(PROVIDER)
        });
        Test.stopTest();

        System.assertEquals(true, ctrl.success, ctrl.message);
        System.assertEquals(true, Integration_Status__c.getInstance(PROVIDER).Is_Connected__c);
        System.assertEquals('acc456', OAuthTokenService.getValidAccessToken(PROVIDER));
        System.assertEquals('ref456', CRM_OAuth_Token__c.getValues(PROVIDER).Refresh_Token__c);
        System.assertEquals(1, [SELECT COUNT() FROM CRM_OAuth_Token__c], 'Tokens must be updated, not duplicated');
        System.assertEquals(1, [SELECT COUNT() FROM Integration_Status__c], 'Status must be updated, not duplicated');
    }

    // ------------------------------------------------------------------
    // State checks
    // ------------------------------------------------------------------
    @isTest
    static void missingState_isRejected() {
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{ 'code' => 'abc' });

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('not valid'), ctrl.message);
        System.assertEquals(0, [SELECT COUNT() FROM CRM_OAuth_Token__c]);
    }

    @isTest
    static void tamperedState_isRejected() {
        String state = GenericOAuthCallback.createState(PROVIDER) + 'x';

        GenericOAuthCallback ctrl = openPage(new Map<String, String>{ 'code' => 'abc', 'state' => state });

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('not valid'), ctrl.message);
        System.assertEquals(0, [SELECT COUNT() FROM Integration_Status__c]);
    }

    @isTest
    static void stateForAnotherUser_isRejected() {
        String payload = PROVIDER + ':005000000000000AAA:' + System.now().addMinutes(5).getTime();
        String state = payload + ':' + GenericOAuthCallback.sign(PROVIDER, payload);

        GenericOAuthCallback ctrl = openPage(new Map<String, String>{ 'code' => 'abc', 'state' => state });

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('not valid'), ctrl.message);
    }

    @isTest
    static void expiredState_isRejected() {
        String state = GenericOAuthCallback.createState(PROVIDER, System.now().addMinutes(-1));

        GenericOAuthCallback ctrl = openPage(new Map<String, String>{ 'code' => 'abc', 'state' => state });

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('expired'), ctrl.message);
    }

    // ------------------------------------------------------------------
    // CRM-side problems
    // ------------------------------------------------------------------
    @isTest
    static void crmDeniedAccess_showsReason() {
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'error' => 'access_denied',
            'error_description' => 'User cancelled',
            'state' => GenericOAuthCallback.createState(PROVIDER)
        });

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('User cancelled'), ctrl.message);
    }

    @isTest
    static void missingCode_isRejected() {
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'state' => GenericOAuthCallback.createState(PROVIDER)
        });

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('authorization code'), ctrl.message);
    }

    @isTest
    static void tokenEndpointError_showsFailure() {
        Test.setMock(HttpCalloutMock.class, new TokenExchangeMock(400, '{"error":"invalid_grant"}'));

        Test.startTest();
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'code' => 'badcode',
            'state' => GenericOAuthCallback.createState(PROVIDER)
        });
        Test.stopTest();

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('Token exchange failed'), ctrl.message);
        System.assertEquals(0, [SELECT COUNT() FROM Integration_Status__c], 'Must not be marked connected');
    }

    @isTest
    static void missingAccessToken_isRejectedWithoutLeakingRefreshToken() {
        Test.setMock(HttpCalloutMock.class, new TokenExchangeMock(200, '{"refresh_token":"ref789"}'));

        Test.startTest();
        GenericOAuthCallback ctrl = openPage(new Map<String, String>{
            'code' => 'somecode',
            'state' => GenericOAuthCallback.createState(PROVIDER)
        });
        Test.stopTest();

        System.assertEquals(false, ctrl.success);
        System.assert(ctrl.message.contains('No access token returned'), ctrl.message);
        System.assert(!ctrl.message.contains('ref789'), 'Message must not contain the refresh token');
    }
}