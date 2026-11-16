/**
 * Class Name   : CRMCalloutQueueableTest
 * Description  : Covers CRMCalloutQueueable + OAuthTokenService.
 *
 * Created by : Chander Kant
 * Oct 28, 2026: updated for the HubSpot v3 sync fix (property lookup, email upsert,
 *               token refresh saved after callouts, Generic_Log__c logging).
 */
@isTest
private class CRMCalloutQueueableTest {

    private static final String GENERIC_PROVIDER = 'HubSpot';
    private static final String MONDAY_PROVIDER  = 'Monday';
    private static final String ZOHO_PROVIDER    = 'Zoho';
    private static final String BLANK_PROVIDER   = 'blankTokenProvider';

    // ------------------------------------------------------------------
    // Mock
    // ------------------------------------------------------------------
    private static Integer calloutCount     = 0;
    private static Integer propertyCalls    = 0;
    private static Integer upsertCalls      = 0;
    private static Integer createCalls      = 0;
    private static Boolean failFirstWith401 = false;
    private static Boolean failWrites       = false;
    private static List<HttpRequest> writeRequests = new List<HttpRequest>();

    private class CrmMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {
            calloutCount++;
            String endpoint = req.getEndpoint() == null ? '' : req.getEndpoint();

            HttpResponse res = new HttpResponse();
            res.setHeader('Content-Type', 'application/json');

            if (failFirstWith401 && calloutCount == 1) {
                res.setStatusCode(401);
                res.setBody('{"message":"unauthorized"}');
                return res;
            }

            if (endpoint.containsIgnoreCase('oauth')) {
                res.setStatusCode(200);
                res.setBody('{"access_token":"refreshed-token","refresh_token":"refresh-token","expires_in":1800}');
            } else if (endpoint.containsIgnoreCase('monday')) {
                res.setStatusCode(200);
                res.setBody(mondayBody());
            } else if (endpoint.contains('/crm/v3/properties/')) {
                propertyCalls++;
                res.setStatusCode(200);
                res.setBody(hubSpotPropertiesBody());
            } else if (endpoint.contains('/batch/upsert')) {
                upsertCalls++;
                writeRequests.add(req);
                res.setStatusCode(failWrites ? 400 : 200);
                res.setBody(failWrites ? '{"status":"error","message":"Property values were not valid"}' : '{"status":"COMPLETE","results":[{"id":"501"}]}');
            } else if (endpoint.contains('/crm/v3/objects/')) {
                createCalls++;
                writeRequests.add(req);
                res.setStatusCode(failWrites ? 400 : 201);
                res.setBody(failWrites ? '{"status":"error"}' : '{"id":"601"}');
            } else {
                res.setStatusCode(200);
                res.setBody('{"id":"1001","status":"ok"}');
            }
            return res;
        }
    }

    private static String mondayBody() {
        return '{"data":{' +
                   '"boards":[{"id":"123456789","name":"Contact",' +
                       '"columns":[{"id":"email","title":"Email"},' +
                                  '{"id":"phone","title":"Phone"}]}],' +
                   '"create_item":{"id":"987654321"},' +
                   '"change_multiple_column_values":{"id":"987654321"}' +
               '},"account_id":12345}';
    }

    private static String hubSpotPropertiesBody() {
        return '{"results":[' +
            '{"name":"firstname","label":"First Name"},' +
            '{"name":"lastname","label":"Last Name"},' +
            '{"name":"email","label":"Email"},' +
            '{"name":"phone","label":"Phone Number"},' +
            '{"name":"name","label":"Name"},' +
            '{"name":"closedate","label":"Close Date"},' +
            '{"name":"hs_object_id","label":"Record ID","modificationMetadata":{"readOnlyValue":true}}' +
        ']}';
    }

    // ------------------------------------------------------------------
    // Data
    // ------------------------------------------------------------------
    @TestSetup
    static void makeData() {
        insert new List<Integration_Status__c>{
            new Integration_Status__c(Name = MONDAY_PROVIDER),
            new Integration_Status__c(Name = 'hubspot'),
            new Integration_Status__c(Name = BLANK_PROVIDER)
        };
        OAuthTokenService.saveTokens(MONDAY_PROVIDER,  'monday-token',  null);
        OAuthTokenService.saveTokens(GENERIC_PROVIDER, 'generic-token', 'refresh-token');
        OAuthTokenService.saveTokens(ZOHO_PROVIDER,    'zoho-token',    null);
        OAuthTokenService.saveTokens(BLANK_PROVIDER,   '',              null);
    }

    private static Map<String, Object> samplePayload() {
        return new Map<String, Object>{
            'Name'  => 'Acme Corp',
            'Email' => 'test@acme.com',
            'Phone' => '9999999999'
        };
    }

    private static Integer logCount(String severity) {
        return [SELECT COUNT() FROM Generic_Log__c WHERE Class_Name__c = 'CRMCalloutQueueable' AND Severity__c = :severity];
    }

    // ------------------------------------------------------------------
    // OAuthTokenService
    // ------------------------------------------------------------------
    @isTest
    static void getValidAccessToken_returnsStoredToken() {
        Test.startTest();
        String token = OAuthTokenService.getValidAccessToken(GENERIC_PROVIDER);
        Test.stopTest();
        System.assertEquals('generic-token', token, 'Should return the token stored in CRM_OAuth_Token__c');
    }

    @isTest
    static void getValidAccessToken_throwsWhenRecordMissing() {
        Boolean thrown = false;
        Test.startTest();
        try {
            OAuthTokenService.getValidAccessToken('providerThatDoesNotExist');
        } catch (CalloutException e) {
            thrown = true;
            System.assert(e.getMessage().contains('CRM not connected'), 'Unexpected message: ' + e.getMessage());
        }
        Test.stopTest();
        System.assert(thrown, 'Expected CalloutException when no setting record exists');
    }

    @isTest
    static void getValidAccessToken_throwsWhenTokenBlank() {
        Boolean thrown = false;
        Test.startTest();
        try {
            OAuthTokenService.getValidAccessToken(BLANK_PROVIDER);
        } catch (CalloutException e) {
            thrown = true;
        }
        Test.stopTest();
        System.assert(thrown, 'Expected CalloutException when the access token is blank');
    }

    // ------------------------------------------------------------------
    // HubSpot
    // ------------------------------------------------------------------
    @isTest
    static void hubSpot_contactWithEmail_upsertsByEmailUsingInternalNames() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Map<String, Object> payload = new Map<String, Object>{
            'First Name'    => 'John',
            'Last Name'     => 'Doe',
            'Email'         => 'john@acme.com',
            'Not In HubSpot'=> 'x'
        };

        Test.startTest();
        new CRMCalloutQueueable(GENERIC_PROVIDER, 'Contact', payload, 'CREATE').execute(null);
        Test.stopTest();

        System.assertEquals(1, propertyCalls, 'Contact properties should be read once');
        System.assertEquals(1, upsertCalls, 'Contact should be upserted by email');
        String body = writeRequests[0].getBody();
        System.assert(body.contains('"firstname":"John"'), body);
        System.assert(body.contains('"idProperty":"email"'), body);
        System.assert(writeRequests[0].getEndpoint().endsWith('/crm/v3/objects/contacts/batch/upsert'));
        System.assertEquals(1, logCount('Low'), 'Unknown field should be logged as a mapping warning');
        System.assertEquals(0, logCount('High'), 'No errors expected');
    }

    @isTest
    static void hubSpot_withoutEmail_createsRecord() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(GENERIC_PROVIDER, 'Company',
            new Map<String, Object>{ 'Name' => 'Acme', 'Close Date' => Date.newInstance(2026, 10, 28) }, 'CREATE').execute(null);
        Test.stopTest();

        System.assertEquals(1, createCalls);
        System.assert(writeRequests[0].getEndpoint().endsWith('/crm/v3/objects/companies'));
        System.assert(writeRequests[0].getBody().contains('"properties"'));
    }

    @isTest
    static void hubSpot_bulkRequests_readPropertiesOnce() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        List<IntegrationSyncService.CRMCalloutRequest> requests = new List<IntegrationSyncService.CRMCalloutRequest>{
            new IntegrationSyncService.CRMCalloutRequest('HubSpot', 'Contact', new Map<String, Object>{ 'Email' => 'a@x.com' }, 'CREATE'),
            new IntegrationSyncService.CRMCalloutRequest('HubSpot', 'Contact', new Map<String, Object>{ 'Email' => 'b@x.com' }, 'UPDATE')
        };

        Test.startTest();
        new CRMCalloutQueueable(requests).execute(null);
        Test.stopTest();

        System.assertEquals(1, propertyCalls, 'Property lookup should be cached');
        System.assertEquals(2, upsertCalls);
    }

    @isTest
    static void hubSpot_401_refreshesTokenAndSavesItAfterCallouts() {
        failFirstWith401 = true;
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(GENERIC_PROVIDER, 'Contact', samplePayload(), 'UPDATE').execute(null);
        Test.stopTest();

        System.assertEquals(1, upsertCalls, 'Request should go through after the token refresh');
        System.assertEquals('refreshed-token', OAuthTokenService.getValidAccessToken(GENERIC_PROVIDER),
            'Refreshed token should be saved');
    }

    @isTest
    static void hubSpot_errorResponse_isLogged() {
        failWrites = true;
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(GENERIC_PROVIDER, 'Contact', samplePayload(), 'CREATE').execute(null);
        Test.stopTest();

        System.assertEquals(1, logCount('High'), 'HubSpot error should be written to Generic_Log__c');
    }

    @isTest
    static void hubSpot_noMatchingFields_isLogged() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(GENERIC_PROVIDER, 'Contact', new Map<String, Object>{ 'Unknown' => 'x' }, 'CREATE').execute(null);
        Test.stopTest();

        System.assertEquals(0, upsertCalls + createCalls);
        System.assertEquals(1, logCount('High'));
    }

    @isTest
    static void delete_isNotSent() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(GENERIC_PROVIDER, 'Contact', samplePayload(), 'DELETE').execute(null);
        Test.stopTest();

        System.assertEquals(0, calloutCount);
    }

    // ------------------------------------------------------------------
    // Generic provider (Zoho)
    // ------------------------------------------------------------------
    @isTest
    static void genericProvider_sendsCallout() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(ZOHO_PROVIDER, 'Lead', samplePayload(), 'CREATE').execute(null);
        Test.stopTest();

        System.assert(calloutCount > 0 || logCount('High') > 0, 'Expected a callout or a logged config error');
    }

    // ------------------------------------------------------------------
    // Monday.com
    // ------------------------------------------------------------------
    @isTest
    static void monday_createItem() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Test.startTest();
        new CRMCalloutQueueable(MONDAY_PROVIDER, 'Contact', samplePayload(), 'CREATE').execute(null);
        Test.stopTest();
        System.assert(calloutCount > 0, 'Expected board lookup + create_item callouts');
    }

    @isTest
    static void monday_updateItem() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Map<String, Object> payload = samplePayload();
        payload.put('mondayItemId', '987654321');

        Test.startTest();
        new CRMCalloutQueueable(MONDAY_PROVIDER, 'Contact', payload, 'UPDATE').execute(null);
        Test.stopTest();
        System.assert(calloutCount > 0, 'Expected board lookup + update callouts');
    }

    @isTest
    static void monday_updateWithoutKnownItem_createsItem() {
        // Nov 13, 2026: an update for a record that was never synced creates the Monday item
        // (board lookup + column lookup + create_item) instead of being dropped.
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Test.startTest();
        new CRMCalloutQueueable(MONDAY_PROVIDER, 'Contact', samplePayload(), 'UPDATE').execute(null);
        Test.stopTest();
        System.assertEquals(3, calloutCount, 'Board lookup, column lookup and create_item');
        System.assertEquals(0, logCount('High'), 'No errors expected');
    }

    // ------------------------------------------------------------------
    // Failure paths + enqueue
    // ------------------------------------------------------------------
    @isTest
    static void missingTokenIsLogged() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Test.startTest();
        new CRMCalloutQueueable('providerWithNoSetting', 'Contact', samplePayload(), 'CREATE').execute(null);
        Test.stopTest();
        System.assertEquals(1, logCount('High'), 'Missing connection should be logged');
    }

    @isTest
    static void blankProviderIsLogged() {
        Test.startTest();
        new CRMCalloutQueueable(null, 'Contact', samplePayload(), 'CREATE').execute(null);
        new CRMCalloutQueueable((List<IntegrationSyncService.CRMCalloutRequest>) null).execute(null);
        Test.stopTest();
        System.assertEquals(1, logCount('High'));
    }

    @isTest
    static void queueableCanBeEnqueued() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Test.startTest();
        System.enqueueJob(new CRMCalloutQueueable(MONDAY_PROVIDER, 'Contact', samplePayload(), 'CREATE'));
        Test.stopTest();
        System.assertEquals(1, [SELECT COUNT() FROM AsyncApexJob WHERE JobType = 'Queueable'],
            'Queueable should have been enqueued and executed');
    }
}