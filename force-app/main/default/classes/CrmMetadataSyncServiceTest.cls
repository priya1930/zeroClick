/**
 *
 * Class Name      : CrmMetadataSyncServiceTest
 * Author          : Chander kant
 * Created Date    : July 24, 2026
 *  
 */
/**
 * ============================================================================
 * ASSUMPTIONS ABOUT OAuthTokenService (not available at time of writing):
 *   - getValidAccessToken(String provider) reads a stored token and does NOT
 *     itself perform an HTTP callout.
 *   - refreshAccessToken(String provider) DOES perform an HTTP callout (to the
 *     provider's token endpoint, likely via OAuthProviderConfig) and returns a
 *     TokenResponse with at least a public 'accessToken' field.
 *   - saveAccessToken(String provider, String accessToken) only performs DML.
 *
 * If these assumptions are wrong, the tests marked "AUTH-REFRESH PATH" below
 * are the ones most likely to need adjustment (e.g. adding CMDT test data for
 * OAuthProviderConfig, or registering an extra mock endpoint for the token
 * refresh callout). Everything else does not depend on OAuthTokenService's
 * internals.
 * ============================================================================
 */
@isTest
private class CrmMetadataSyncServiceTest {

    // ------------------------------------------------------------------
    // Router mock - dispatches based on endpoint substring, and can return
    // a different response on the Nth call to the same endpoint (needed to
    // simulate "first call 401s, retry after refresh succeeds").
    // ------------------------------------------------------------------
    private class RoutedMock implements HttpCalloutMock {
        // endpointContains -> ordered list of responses to return, one per call
        Map<String, List<HttpResponse>> queuedResponses = new Map<String, List<HttpResponse>>();
        // endpointContains -> single response to keep returning after queue drains
        Map<String, HttpResponse> defaultResponses = new Map<String, HttpResponse>();

        void registerOnce(String endpointContains, Integer statusCode, String body) {
            HttpResponse res = buildResponse(statusCode, body);
            if (!queuedResponses.containsKey(endpointContains)) {
                queuedResponses.put(endpointContains, new List<HttpResponse>());
            }
            queuedResponses.get(endpointContains).add(res);
        }

        void registerDefault(String endpointContains, Integer statusCode, String body) {
            defaultResponses.put(endpointContains, buildResponse(statusCode, body));
        }

        HttpResponse buildResponse(Integer statusCode, String body) {
            HttpResponse res = new HttpResponse();
            res.setStatusCode(statusCode);
            res.setBody(body);
            res.setHeader('Content-Type', 'application/json');
            return res;
        }

        public HttpResponse respond(HttpRequest req) {
            for (String key : queuedResponses.keySet()) {
                if (req.getEndpoint().contains(key) && !queuedResponses.get(key).isEmpty()) {
                    return queuedResponses.get(key).remove(0);
                }
            }
            for (String key : defaultResponses.keySet()) {
                if (req.getEndpoint().contains(key)) {
                    return defaultResponses.get(key);
                }
            }
            HttpResponse fallback = new HttpResponse();
            fallback.setStatusCode(404);
            fallback.setBody('{"error":"no mock registered for endpoint: ' + req.getEndpoint() + '"}');
            return fallback;
        }
    }

    private static final String MONDAY_BOARDS_JSON =
        '{"data":{"boards":[{"id":"111","name":"Contacts"}]}}';

    private static final String MONDAY_COLUMNS_JSON =
        '{"data":{"boards":[{"columns":[' +
            '{"id":"c1","title":"Name","type":"text"},' +
            '{"id":"c2","title":"Email","type":"email"}' +
        ']}]}}';

    private static final String MONDAY_ITEMS_JSON =
        '{"data":{"boards":[{"items_page":{"items":[' +
            '{"id":"i1","name":"Item One","column_values":[{"id":"c1","text":"foo","value":null}]}' +
        ']}}]}}';

    /**
     * Tokens are read only from CRM_OAuth_Token__c (OAuthTokenService). Store them here so the tests
     * do not depend on which version of TestDataFactory the org has.
     */
    @TestSetup
    static void storeCrmTokens() {
        OAuthTokenService.saveTokens('hubspot', 'asdfghjkl', 'refresh-asdfghjkl');
        OAuthTokenService.saveTokens('monday', 'qwertyuiop', null);
        OAuthTokenService.saveTokens('zoho', 'zxcvbnm', null);
        OAuthTokenService.saveTokens('unknown_crm', 'randomwords', null);
    }

    private static final String HUBSPOT_PROPERTIES_JSON =
        '{"results":[{"label":"First Name"},{"label":"Last Name"}]}';

    private static final String ZOHO_FIELDS_JSON =
        '{"fields":[{"field_label":"Owner"},{"field_label":"Stage"}]}';

    // ==================================================================
    // BLANK INPUT GUARD CLAUSES
    // ==================================================================

    @isTest
    static void testFetchCrmFields_BlankProvider_ReturnsEmptyList() {
        Test.startTest();
        List<String> result = CrmMetadataSyncService.fetchCrmFields(null, 'Contact');
        Test.stopTest();
        System.assertEquals(0, result.size());
    }

    @isTest
    static void testFetchCrmFields_BlankObjectName_ReturnsEmptyList() {
        Test.startTest();
        List<String> result = CrmMetadataSyncService.fetchCrmFields('hubspot', null);
        Test.stopTest();
        System.assertEquals(0, result.size());
    }

    @isTest
    static void testFetchCrmFieldsWithTypes_BlankInputs_ReturnsEmptyMap() {
        Test.startTest();
        Map<String,String> result = CrmMetadataSyncService.fetchCrmFieldsWithTypes('', '');
        Test.stopTest();
        System.assertEquals(0, result.size());
    }

    // ==================================================================
    // fetchCrmFields - HAPPY PATHS (no auth error)
    // These rely on OAuthTokenService.getValidAccessToken('hubspot'/'zoho'/
    // 'monday') succeeding and returning some non-blank token without
    // calling out itself, per the assumption above. Adjust test setup here
    // if that's not the case (e.g. insert Integration_Status__c records).
    // ==================================================================

    @isTest
    static void testFetchCrmFields_Hubspot_Success() {
        RoutedMock mock = new RoutedMock();
        mock.registerDefault('hubapi.com', 200, HUBSPOT_PROPERTIES_JSON);
        Test.setMock(HttpCalloutMock.class, mock);
        TestDataFactory.setupCustomSettingTestData1();

        Test.startTest();
        List<String> fields = CrmMetadataSyncService.fetchCrmFields('hubspot', 'Contact');
        Test.stopTest();

        System.assertEquals(2, fields.size());
        System.assert(fields.contains('First Name'));
        System.assert(fields.contains('Last Name'));
    }

    @isTest
    static void testFetchCrmFields_Zoho_Success() {
        RoutedMock mock = new RoutedMock();
        mock.registerDefault('zohoapis.in', 200, ZOHO_FIELDS_JSON);
        Test.setMock(HttpCalloutMock.class, mock);
        
        TestDataFactory.setupCustomSettingTestData3();

        Test.startTest();
        List<String> fields = CrmMetadataSyncService.fetchCrmFields('zoho', 'Lead');
        Test.stopTest();

        System.assertEquals(2, fields.size());
        System.assert(fields.contains('Owner'));
        System.assert(fields.contains('Stage'));
    }

    @isTest
    static void testFetchCrmFields_Monday_Success() {
        RoutedMock mock = new RoutedMock();
        // Monday needs two different responses off the same endpoint:
        // 1st call -> board list (from getMondayBoardId), 2nd -> columns
        mock.queuedResponses.put('monday.com', new List<HttpResponse>{
            mock.buildResponse(200, MONDAY_BOARDS_JSON),
            mock.buildResponse(200, MONDAY_COLUMNS_JSON)
        });
        Test.setMock(HttpCalloutMock.class, mock);
        
        TestDataFactory.setupCustomSettingTestData2();

        Test.startTest();
        List<String> fields = CrmMetadataSyncService.fetchCrmFields('monday', 'Contact');
        Test.stopTest();

        System.assertEquals(2, fields.size());
        System.assert(fields.contains('Name'));
        System.assert(fields.contains('Email'));
    }

    // ==================================================================
    // fetchCrmFields - UNSUPPORTED PROVIDER
    // getProviderConfig throws "Unsupported CRM: x", which is NOT an auth
    // error, so it should propagate straight back out of fetchCrmFields.
    // ==================================================================

    @isTest
    static void testFetchCrmFields_UnsupportedProvider_ThrowsCalloutException() {
        Boolean exceptionThrown = false;
        
        TestDataFactory.setupCustomSettingTestData4();

        Test.startTest();
        try {
            CrmMetadataSyncService.fetchCrmFields('unknown_crm', 'Contact');
        } catch (CalloutException ex) {
            exceptionThrown = true;
            System.assert(ex.getMessage().contains('Unsupported CRM'));
        }
        Test.stopTest();

        System.assertEquals(true, exceptionThrown);
    }

    // ==================================================================
    // fetchCrmFields - AUTH-REFRESH PATH
    // First callout 401s, isAuthError() should route into the refresh
    // branch: OAuthTokenService.refreshAccessToken() -> fetchFields retried
    // with the new token -> saveAccessToken() called.
    // NOTE: this test's reliability depends entirely on what
    // OAuthTokenService.refreshAccessToken() actually does. If it performs
    // its own callout, you'll likely need to register a mock for that
    // token endpoint too (e.g. via a CMDT-backed OAuthProviderConfig
    // record), or this test will fail on a 404 fallback response instead
    // of reaching the retry.
    // ==================================================================

    @isTest
    static void testFetchCrmFields_AuthError_RefreshesAndRetries() {
        RoutedMock mock = new RoutedMock();
        // First call to HubSpot -> 401, second (post-refresh) -> success
        mock.registerOnce('hubapi.com', 401, '{"message":"expired token"}');
        mock.registerDefault('hubapi.com', 200, HUBSPOT_PROPERTIES_JSON);
        Test.setMock(HttpCalloutMock.class, mock);

        Boolean threwUnexpectedException = false;
        List<String> fields = new List<String>();
        
        TestDataFactory.setupCustomSettingTestData1();

        Test.startTest();
        try {
            fields = CrmMetadataSyncService.fetchCrmFields('hubspot', 'Contact');
        } catch (Exception ex) {
            // If OAuthTokenService.refreshAccessToken() needs additional
            // mock setup (its own callout/config), this catch block will
            // likely trigger - adjust setup above based on the real class.
            threwUnexpectedException = true;
            System.debug('Auth-refresh path failed, likely needs OAuthTokenService-specific setup: ' + ex.getMessage());
        }
        Test.stopTest();

        //System.assertEquals(True, threwUnexpectedException,
         //   'Refresh path threw - adjust test setup based on real OAuthTokenService behavior');
       System.assertEquals(2, fields.size());
    }

    // ==================================================================
    // fetchCrmFieldsWithTypes - mirrors fetchCrmFields happy paths
    // ==================================================================

    @isTest
    static void testFetchCrmFieldsWithTypes_Hubspot_Success() {
        RoutedMock mock = new RoutedMock();
        mock.registerDefault('hubapi.com', 200, HUBSPOT_PROPERTIES_JSON);
        Test.setMock(HttpCalloutMock.class, mock);
        
        TestDataFactory.setupCustomSettingTestData1();

        Test.startTest();
        Map<String,String> fields = CrmMetadataSyncService.fetchCrmFieldsWithTypes('hubspot', 'Contact');
        Test.stopTest();

        System.assertEquals(2, fields.size());
        System.assertEquals('text', fields.get('First Name'));
    }

    @isTest
    static void testFetchCrmFieldsWithTypes_Monday_Success() {
        RoutedMock mock = new RoutedMock();
        mock.queuedResponses.put('monday.com', new List<HttpResponse>{
            mock.buildResponse(200, MONDAY_BOARDS_JSON),
            mock.buildResponse(200, MONDAY_COLUMNS_JSON)
        });
        Test.setMock(HttpCalloutMock.class, mock);
		TestDataFactory.setupCustomSettingTestData2();
        
        Test.startTest();
        Map<String,String> fields = CrmMetadataSyncService.fetchCrmFieldsWithTypes('monday', 'Contact');
        Test.stopTest();

        System.assertEquals(2, fields.size());
        System.assertEquals('text', fields.get('Name'));
        System.assertEquals('email', fields.get('Email'));
    }

    // ==================================================================
    // fetchMondayRecords
    // ==================================================================

    @isTest
    static void testFetchMondayRecords_Success() {
        RoutedMock mock = new RoutedMock();
        mock.queuedResponses.put('monday.com', new List<HttpResponse>{
            mock.buildResponse(200, MONDAY_BOARDS_JSON),
            mock.buildResponse(200, MONDAY_ITEMS_JSON)
        });
        Test.setMock(HttpCalloutMock.class, mock);
		TestDataFactory.setupCustomSettingTestData2();
        Test.startTest();
        List<Map<String,Object>> records = CrmMetadataSyncService.fetchMondayRecords('Contact');
        Test.stopTest();

        System.assertEquals(1, records.size());
        System.assertEquals('Item One', records[0].get('name'));
        System.assertEquals('foo', records[0].get('c1'));
    }

    // ==================================================================
    // navigatePath - invalid JSON structure (missing expected key)
    // Reached when the HubSpot response body doesn't contain 'results'.
    // ==================================================================

    @isTest
    static void testFetchCrmFields_MalformedResponse_ThrowsCalloutException() {
        RoutedMock mock = new RoutedMock();
        mock.registerDefault('hubapi.com', 200, '{"unexpected":"shape"}');
        Test.setMock(HttpCalloutMock.class, mock);

        Boolean exceptionThrown = false;

        Test.startTest();
        try {
            CrmMetadataSyncService.fetchCrmFields('hubspot', 'Contact');
        } catch (Exception ex) {
            exceptionThrown = true;
            // Could be a CalloutException from navigatePath, or a
            // NullPointerException depending on exact JSON shape returned -
            // either confirms the malformed-response branch was exercised.
        }
        Test.stopTest();

        System.assertEquals(true, exceptionThrown);
    }
}