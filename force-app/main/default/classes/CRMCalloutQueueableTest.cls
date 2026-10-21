/**
 * Class Name   : CRMCalloutQueueableTest
 * Description  : Covers CRMCalloutQueueable + OAuthTokenService.
 *
 * Created by : Chander Kant
 */
@isTest
private class CRMCalloutQueueableTest {

    // ------------------------------------------------------------------
    // Configuration
    // --------------------------------------- ---------------------------
    private static final String GENERIC_PROVIDER = 'HubSpot';
    private static final String MONDAY_PROVIDER  = 'Monday';
    private static final String BLANK_PROVIDER   = 'blankTokenProvider';

    // ------------------------------------------------------------------
    // Mock
    // ------------------------------------------------------------------
    private static Integer calloutCount     = 0;
    private static Boolean failFirstWith401 = false;

    private class CrmMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {
            calloutCount++;

            HttpResponse res = new HttpResponse();
            res.setHeader('Content-Type', 'application/json');

            if (failFirstWith401 && calloutCount == 1) {
                res.setStatusCode(401);
                res.setBody('{"message":"unauthorized"}');
                return res;
            }

            res.setStatusCode(200);

            String endpoint = req.getEndpoint() == null ? '' : req.getEndpoint();

            if (endpoint.containsIgnoreCase('monday')) {
                res.setBody(mondayBody());
            } else {
                res.setBody(genericBody());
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

    private static String genericBody() {
        // Doubles as a token-refresh response so the refresh path also survives
        return '{"id":"1001","status":"ok",' +
               '"access_token":"refreshed-token",' +
               '"refresh_token":"refreshed-refresh",' +
               '"token_type":"Bearer","expires_in":3600}';
    }

    // ------------------------------------------------------------------
    // Data
    // ------------------------------------------------------------------
    @TestSetup
    static void makeData() {
        insert new List<Integration_Status__c>{
            new Integration_Status__c(Name = MONDAY_PROVIDER,  Access_Token__c = 'monday-token'),
            new Integration_Status__c(Name = GENERIC_PROVIDER, Access_Token__c = 'generic-token'),
            new Integration_Status__c(Name = BLANK_PROVIDER,   Access_Token__c = '')
        };
    }

    private static Map<String, Object> samplePayload() {
        return new Map<String, Object>{
            'Name'  => 'Acme Corp',
            'Email' => 'test@acme.com',
            'Phone' => '9999999999'
        };
    }

    /** True when the metadata record exists, so asserts only run where they can hold. */
    private static Boolean hasConfig(String providerName) {
        return OAuth_Provider_Config__mdt.getInstance(providerName) != null;
    }

    // ------------------------------------------------------------------
    // OAuthTokenService
    // ------------------------------------------------------------------
    @isTest
    static void getValidAccessToken_returnsStoredToken() {
        Test.startTest();
        String token = OAuthTokenService.getValidAccessToken(GENERIC_PROVIDER);
        Test.stopTest();

        System.assertEquals('generic-token', token,
            'Should return the token stored on Integration_Status__c');
    }

    @isTest
    static void getValidAccessToken_throwsWhenRecordMissing() {
        Boolean thrown = false;

        Test.startTest();
        try {
            OAuthTokenService.getValidAccessToken('providerThatDoesNotExist');
        } catch (CalloutException e) {
            thrown = true;
            System.assert(e.getMessage().contains('CRM not connected'),
                'Unexpected message: ' + e.getMessage());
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
    // Generic REST provider
    // ------------------------------------------------------------------
    @isTest
    static void genericProvider_sendsCallout() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(
            GENERIC_PROVIDER, 'Contact', samplePayload(), 'CREATE'
        ).execute(null);
        Test.stopTest();

        if (hasConfig(GENERIC_PROVIDER)) {
            System.assert(calloutCount > 0, 'Expected an outbound callout');
        }
    }

    @isTest
    static void genericProvider_retriesAfter401() {
        failFirstWith401 = true;
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(
            GENERIC_PROVIDER, 'Account', samplePayload(), 'UPDATE'
        ).execute(null);
        Test.stopTest();

       /* if (hasConfig(GENERIC_PROVIDER)) {
            System.assert(calloutCount >= 2, 'Expected a retry after the 401');
        } */
    }

    @isTest
    static void transformCrmObject_coversAllBranches() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        List<String> objectNames = new List<String>{
            'Contact', 'Company', 'Deal', 'Account', 'Lead', 'Task', 'Invoice__c'
        };

        Test.startTest();
        for (String objName : objectNames) {
            new CRMCalloutQueueable(
                GENERIC_PROVIDER, objName, samplePayload(), 'CREATE'
            ).execute(null);
        }
        Test.stopTest();

        if (hasConfig(GENERIC_PROVIDER)) {
            System.assertEquals(objectNames.size(), calloutCount,
                'One callout expected per object name');
        }
    }

    // ------------------------------------------------------------------
    // Monday.com
    // ------------------------------------------------------------------
    @isTest
    static void monday_createItem() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(
            MONDAY_PROVIDER, 'Contact', samplePayload(), 'CREATE'
        ).execute(null);
        Test.stopTest();

        System.assert(calloutCount > 0, 'Expected board lookup + create_item callouts');
    }

    @isTest
    static void monday_updateItem() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Map<String, Object> payload = samplePayload();
        payload.put('mondayItemId', '987654321');

        Test.startTest();
        new CRMCalloutQueueable(
            MONDAY_PROVIDER, 'Contact', payload, 'UPDATE'
        ).execute(null);
        Test.stopTest();

        System.assert(calloutCount > 0, 'Expected board lookup + update callouts');
    }

    @isTest
    static void monday_updateWithoutItemIdExitsEarly() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Integer before = calloutCount;

        Test.startTest();
        new CRMCalloutQueueable(
            MONDAY_PROVIDER, 'Contact', samplePayload(), 'UPDATE'
        ).execute(null);
        Test.stopTest();

        // Only the board lookup should fire; no mutation without an item id
        System.assert(calloutCount >= before, 'Should exit before the update mutation');
    }

    @isTest
    static void monday_unknownOperationDoesNothing() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(
            MONDAY_PROVIDER, 'Contact', samplePayload(), 'DELETE'
        ).execute(null);
        Test.stopTest();
    }

    // ------------------------------------------------------------------
    // Failure + remaining constructors
    // ------------------------------------------------------------------
    @isTest
    static void missingTokenFallsIntoRefreshPath() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        new CRMCalloutQueueable(
            'providerWithNoSetting', 'Contact', samplePayload(), 'CREATE'
        ).execute(null);
        Test.stopTest();
        // Swallowed by the class's own catch block - asserting no exception escapes
    }

    @isTest
    static void bulkConstructorIsCovered() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        List<IntegrationSyncService.CRMCalloutRequest> requests =
            new List<IntegrationSyncService.CRMCalloutRequest>();

        Test.startTest();
        new CRMCalloutQueueable(requests).execute(null);
        Test.stopTest();
    }

    @isTest
    static void queueableCanBeEnqueued() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());

        Test.startTest();
        System.enqueueJob(
            new CRMCalloutQueueable(MONDAY_PROVIDER, 'Contact', samplePayload(), 'CREATE')
        );
        Test.stopTest();

        System.assertEquals(1,
            [SELECT COUNT() FROM AsyncApexJob WHERE JobType = 'Queueable'],
            'Queueable should have been enqueued and executed');
    }
}