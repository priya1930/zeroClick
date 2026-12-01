/**
 * Class Name   : CRMSyncProvidersTest
 * Description  : Covers the Nov 13, 2026 additions to CRMCalloutQueueable: CRM record links
 *                (CRM_Sync_Link__c), HubSpot update / delete / Lead -> Contact, Monday.com column
 *                formatting, create / update / delete, and Zoho CRM records API.
 */
@isTest
private class CRMSyncProvidersTest {

    // ------------------------------------------------------------------
    // Router mock: answers by provider and by what the request asks for,
    // and records every request so tests can check endpoints and bodies.
    // ------------------------------------------------------------------
    private static List<HttpRequest> sent = new List<HttpRequest>();
    private static Boolean hubSpotUpdateNotFound = false;
    private static Boolean mondayUpdateNotFound = false;
    private static Boolean mondayCreateFails = false;
    private static Boolean zohoUpdateNotFound = false;

    private class SyncMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {
            sent.add(req);
            String endpoint = req.getEndpoint() == null ? '' : req.getEndpoint();
            String body = req.getBody() == null ? '' : req.getBody();
            HttpResponse res = new HttpResponse();
            res.setHeader('Content-Type', 'application/json');
            res.setStatusCode(200);

            if (endpoint.contains('hubapi.com')) {
                if (endpoint.contains('/crm/v3/properties/')) {
                    res.setBody('{"results":['
                        + '{"name":"email","label":"Email","type":"string"},'
                        + '{"name":"firstname","label":"First Name","type":"string"},'
                        + '{"name":"lastname","label":"Last Name","type":"string"},'
                        + '{"name":"hs_full_name_or_email","label":"Full name or email","modificationMetadata":{"readOnlyValue":true}}'
                        + ']}');
                } else if (endpoint.endsWith('/batch/update')) {
                    if (hubSpotUpdateNotFound) {
                        res.setStatusCode(400);
                        res.setBody('{"status":"error","category":"OBJECT_NOT_FOUND","message":"Object not found"}');
                    } else {
                        res.setBody('{"status":"COMPLETE","results":[{"id":"777"}]}');
                    }
                } else if (endpoint.endsWith('/batch/upsert')) {
                    res.setBody('{"status":"COMPLETE","results":[{"id":"501"}]}');
                } else if (req.getMethod() == 'DELETE') {
                    res.setStatusCode(204);
                    res.setBody('');
                } else {
                    res.setStatusCode(201);
                    res.setBody('{"id":"601"}');
                }
            } else if (endpoint.contains('monday.com')) {
                if (body.contains('boards (limit')) {
                    res.setBody('{"data":{"boards":[{"id":"111","name":"Leads"},{"id":"222","name":"Contacts"}]}}');
                } else if (body.contains('columns')) {
                    res.setBody('{"data":{"boards":[{"columns":['
                        + '{"id":"name","title":"Name","type":"name"},'
                        + '{"id":"email_1","title":"Email","type":"email"},'
                        + '{"id":"phone_1","title":"Phone","type":"phone"},'
                        + '{"id":"status_1","title":"Status","type":"status"},'
                        + '{"id":"date_1","title":"Created","type":"date"},'
                        + '{"id":"tags_1","title":"Tags","type":"dropdown"},'
                        + '{"id":"vip_1","title":"VIP","type":"checkbox"},'
                        + '{"id":"site_1","title":"Website","type":"link"},'
                        + '{"id":"owner_1","title":"Owner","type":"people"}'
                        + ']}]}}');
                } else if (body.contains('change_multiple_column_values')) {
                    res.setBody(mondayUpdateNotFound
                        ? '{"errors":[{"message":"Item not found in board"}],"error_code":"InvalidItemIdException"}'
                        : '{"data":{"change_multiple_column_values":{"id":"900"}}}');
                } else if (body.contains('create_item')) {
                    res.setBody(mondayCreateFails
                        ? '{"error_message":"Column value is invalid","error_code":"ColumnValueException"}'
                        : '{"data":{"create_item":{"id":"901"}}}');
                } else if (body.contains('delete_item')) {
                    res.setBody('{"data":{"delete_item":{"id":"900"}}}');
                } else {
                    res.setBody('{"data":{}}');
                }
            } else if (endpoint.contains('zohoapis')) {
                if (endpoint.contains('/settings/fields')) {
                    res.setBody('{"fields":['
                        + '{"api_name":"Last_Name","field_label":"Last Name","data_type":"text"},'
                        + '{"api_name":"Email","field_label":"Email","data_type":"email"},'
                        + '{"api_name":"No_of_Employees","field_label":"No. of Employees","data_type":"integer"},'
                        + '{"api_name":"Annual_Revenue","field_label":"Annual Revenue","data_type":"currency"},'
                        + '{"api_name":"Email_Opt_Out","field_label":"Email Opt Out","data_type":"boolean"},'
                        + '{"api_name":"Follow_Up","field_label":"Follow Up","data_type":"date"},'
                        + '{"api_name":"Interests","field_label":"Interests","data_type":"multiselectpicklist"},'
                        + '{"api_name":"Owner","field_label":"Lead Owner","data_type":"ownerlookup"},'
                        + '{"api_name":"Created_Time","field_label":"Created Time","data_type":"datetime","read_only":true}'
                        + ']}');
                } else if (req.getMethod() == 'DELETE') {
                    res.setBody('{"data":[{"code":"SUCCESS","details":{"id":"z-1"},"status":"success"}]}');
                } else if (req.getMethod() == 'PUT') {
                    if (zohoUpdateNotFound) {
                        res.setStatusCode(400);
                        res.setBody('{"data":[{"code":"INVALID_DATA","details":{},"message":"the id given seems to be invalid","status":"error"}]}');
                    } else {
                        res.setBody('{"data":[{"code":"SUCCESS","details":{"id":"z-1"},"status":"success"}]}');
                    }
                } else {
                    res.setStatusCode(201);
                    res.setBody('{"data":[{"code":"SUCCESS","details":{"id":"z-2"},"status":"success"}]}');
                }
            } else {
                res.setBody('{}');
            }
            return res;
        }
    }

    // ------------------------------------------------------------------
    // Data
    // ------------------------------------------------------------------
    @TestSetup
    static void makeData() {
        OAuthTokenService.saveTokens('HubSpot', 'hubspot-token', 'hubspot-refresh');
        OAuthTokenService.saveTokens('Monday', 'monday-token', null);
        OAuthTokenService.saveTokens('Zoho', 'zoho-token', 'zoho-refresh');
        // Trigger syncs are off in these tests: no Integration_Field_Mapping__c rows exist.
        insert new Lead(FirstName = 'Ada', LastName = 'Lovelace', Company = 'Analytical Engines', Email = 'ada@example.com');
    }

    private static Lead testLead() {
        return [SELECT Id FROM Lead WHERE Email = 'ada@example.com' LIMIT 1];
    }

    private static IntegrationSyncService.CRMCalloutRequest request(String provider, String crmObject,
                                                                    Map<String, Object> payload, String operation) {
        IntegrationSyncService.CRMCalloutRequest r =
            new IntegrationSyncService.CRMCalloutRequest(provider, crmObject, payload, operation);
        r.sfObject = 'Lead';
        r.recordId = testLead().Id;
        r.recordName = 'Ada Lovelace';
        return r;
    }

    private static void run(IntegrationSyncService.CRMCalloutRequest r) {
        new CRMCalloutQueueable(new List<IntegrationSyncService.CRMCalloutRequest>{ r }).execute(null);
    }

    private static void link(String provider, String crmObject, String crmId) {
        Id leadId = testLead().Id;
        Database.insert(new CRM_Sync_Link__c(
            Link_Key__c = provider + '|' + crmObject + '|' + leadId,
            Provider__c = provider, Salesforce_Object__c = 'Lead', Salesforce_Record_Id__c = leadId,
            CRM_Object__c = crmObject, CRM_Record_Id__c = crmId), true, AccessLevel.SYSTEM_MODE);
    }

    private static String linkedId(String provider, String crmObject) {
        List<CRM_Sync_Link__c> links = [
            SELECT CRM_Record_Id__c FROM CRM_Sync_Link__c
            WHERE Link_Key__c = :(provider + '|' + crmObject + '|' + testLead().Id)
            WITH SYSTEM_MODE
        ];
        return links.isEmpty() ? null : links[0].CRM_Record_Id__c;
    }

    private static HttpRequest sentTo(String endpointPart, String bodyPart) {
        for (HttpRequest r : sent) {
            if (r.getEndpoint().contains(endpointPart) && (bodyPart == null || (r.getBody() != null && r.getBody().contains(bodyPart)))) {
                return r;
            }
        }
        return null;
    }

    private static Integer errorLogs() {
        return [SELECT COUNT() FROM Generic_Log__c WHERE Class_Name__c = 'CRMCalloutQueueable' AND Severity__c = 'High'];
    }

    private static Integer warningLogs() {
        return [SELECT COUNT() FROM Generic_Log__c WHERE Class_Name__c = 'CRMCalloutQueueable' AND Severity__c = 'Low'];
    }

    // ------------------------------------------------------------------
    // HubSpot
    // ------------------------------------------------------------------
    @isTest
    static void hubSpot_leadIsSyncedAsContact_andLinked() {
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('HubSpot', 'Lead', new Map<String, Object>{ 'Email' => 'ada@example.com', 'Last Name' => 'Lovelace' }, 'CREATE'));
        Test.stopTest();

        System.assertNotEquals(null, sentTo('/crm/v3/properties/contacts', null), 'Lead target should read contact properties');
        System.assertNotEquals(null, sentTo('/crm/v3/objects/contacts/batch/upsert', '"lastname":"Lovelace"'));
        System.assertEquals('501', linkedId('hubspot', 'Lead'), 'HubSpot id should be remembered');
        System.assertEquals(0, errorLogs());
    }

    @isTest
    static void hubSpot_readOnlyPropertyIsSkipped() {
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('HubSpot', 'Contact', new Map<String, Object>{ 'Email' => 'ada@example.com', 'Full name or email' => 'Ada' }, 'CREATE'));
        Test.stopTest();

        System.assert(!sentTo('/batch/upsert', null).getBody().contains('hs_full_name_or_email'), 'Read-only property must not be sent');
        System.assertEquals(1, warningLogs(), 'Read-only field is reported as a mapping warning');
    }

    @isTest
    static void hubSpot_linkedRecord_isUpdatedInPlace() {
        link('hubspot', 'Company', '777');
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('HubSpot', 'Company', new Map<String, Object>{ 'Email' => 'billing@example.com' }, 'UPDATE'));
        Test.stopTest();

        HttpRequest updateCall = sentTo('/crm/v3/objects/companies/batch/update', '"id":"777"');
        System.assertNotEquals(null, updateCall, 'Known record should be updated by id');
        System.assertEquals('777', linkedId('hubspot', 'Company'));
    }

    @isTest
    static void hubSpot_linkedRecordDeletedInHubSpot_isCreatedAgain() {
        link('hubspot', 'Company', '777');
        hubSpotUpdateNotFound = true;
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('HubSpot', 'Company', new Map<String, Object>{ 'Email' => 'billing@example.com' }, 'UPDATE'));
        Test.stopTest();

        System.assertEquals('601', linkedId('hubspot', 'Company'), 'A fresh HubSpot record should replace the missing one');
        System.assertEquals(0, errorLogs());
    }

    @isTest
    static void hubSpot_delete_removesRecordAndLink() {
        link('hubspot', 'Company', '777');
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('HubSpot', 'Company', new Map<String, Object>(), 'DELETE'));
        Test.stopTest();

        HttpRequest deleteCall = sentTo('/crm/v3/objects/companies/777', null);
        System.assertEquals('DELETE', deleteCall.getMethod());
        System.assertEquals(null, linkedId('hubspot', 'Company'), 'Link should be removed');
    }

    // ------------------------------------------------------------------
    // Monday.com
    // ------------------------------------------------------------------
    @isTest
    static void monday_create_formatsColumnsByType_andLinks() {
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Monday', 'Lead', new Map<String, Object>{
            'Name' => 'Ada Lovelace',
            'Email' => 'ada@example.com',
            'Phone' => '+44 20 7946 0000',
            'Status' => 'Working',
            'Created' => Date.newInstance(2026, 11, 13),
            'Tags' => 'Math;Engines',
            'VIP' => true,
            'Website' => 'example.com',
            'Owner' => 'Someone',
            'Not On Board' => 'x'
        }, 'CREATE'));
        Test.stopTest();

        HttpRequest create = sentTo('monday.com', 'create_item');
        System.assertNotEquals(null, create, 'Item should be created');
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(create.getBody());
        Map<String, Object> variables = (Map<String, Object>) body.get('variables');
        System.assertEquals('111', variables.get('board'), 'Lead should go to the "Leads" board');
        System.assertEquals('Ada Lovelace', variables.get('name'));

        Map<String, Object> cols = (Map<String, Object>) JSON.deserializeUntyped((String) variables.get('cols'));
        System.assertEquals('ada@example.com', ((Map<String, Object>) cols.get('email_1')).get('email'));
        System.assertEquals('+442079460000', ((Map<String, Object>) cols.get('phone_1')).get('phone'));
        System.assertEquals('Working', ((Map<String, Object>) cols.get('status_1')).get('label'));
        System.assertEquals('2026-11-13', ((Map<String, Object>) cols.get('date_1')).get('date'));
        System.assertEquals(2, ((List<Object>) ((Map<String, Object>) cols.get('tags_1')).get('labels')).size());
        System.assertEquals('true', ((Map<String, Object>) cols.get('vip_1')).get('checked'));
        System.assertEquals('https://example.com', ((Map<String, Object>) cols.get('site_1')).get('url'));
        System.assert(!cols.containsKey('owner_1'), 'People columns are not written');
        System.assertEquals('2024-10', create.getHeader('API-Version'));

        System.assertEquals('901', linkedId('monday', 'Lead'), 'Monday item id should be remembered');
        System.assertEquals(1, warningLogs(), 'Unknown and unsupported columns are reported once');
    }

    @isTest
    static void monday_linkedItem_isUpdatedWithName() {
        link('monday', 'Lead', '900');
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Monday', 'Lead', new Map<String, Object>{ 'Email' => 'ada@example.com' }, 'UPDATE'));
        Test.stopTest();

        HttpRequest updateCall = sentTo('monday.com', 'change_multiple_column_values');
        System.assertNotEquals(null, updateCall);
        System.assert(updateCall.getBody().contains('Ada Lovelace'), 'Record name keeps the item name current');
        System.assertEquals(null, sentTo('monday.com', 'create_item'), 'No duplicate item');
    }

    @isTest
    static void monday_itemDeletedInMonday_isCreatedAgain() {
        link('monday', 'Lead', '900');
        mondayUpdateNotFound = true;
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Monday', 'Lead', new Map<String, Object>{ 'Email' => 'ada@example.com' }, 'UPDATE'));
        Test.stopTest();

        System.assertNotEquals(null, sentTo('monday.com', 'create_item'));
        System.assertEquals('901', linkedId('monday', 'Lead'));
        System.assertEquals(0, errorLogs());
    }

    @isTest
    static void monday_error_isLogged() {
        mondayCreateFails = true;
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Monday', 'Lead', new Map<String, Object>{ 'Email' => 'ada@example.com' }, 'CREATE'));
        Test.stopTest();

        System.assertEquals(1, errorLogs(), 'Monday errors arrive with HTTP 200 and must still be logged');
        System.assertEquals(null, linkedId('monday', 'Lead'));
    }

    @isTest
    static void monday_delete_removesItemAndLink() {
        link('monday', 'Lead', '900');
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Monday', 'Lead', new Map<String, Object>(), 'DELETE'));
        Test.stopTest();

        System.assertNotEquals(null, sentTo('monday.com', 'delete_item'));
        System.assertEquals(null, linkedId('monday', 'Lead'));
    }

    // ------------------------------------------------------------------
    // Zoho CRM
    // ------------------------------------------------------------------
    @isTest
    static void zoho_leadWithEmail_isUpsertedWithApiNamesAndTypes() {
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Zoho', 'Lead', new Map<String, Object>{
            'Last Name' => 'Lovelace',
            'Email' => 'ada@example.com',
            'No. of Employees' => 250,
            'Annual Revenue' => 1250000.50,
            'Email Opt Out' => true,
            'Follow Up' => Date.newInstance(2026, 12, 1),
            'Interests' => 'Math;Engines',
            'Lead Owner' => 'someone',
            'Created Time' => System.now()
        }, 'CREATE'));
        Test.stopTest();

        HttpRequest fieldsCall = sentTo('/crm/v2/settings/fields?module=Leads', null);
        System.assertNotEquals(null, fieldsCall, 'Fields are read for the Leads module');
        System.assertEquals('Zoho-oauthtoken zoho-token', fieldsCall.getHeader('Authorization'));

        HttpRequest upsertCall = sentTo('/crm/v2/Leads/upsert', null);
        System.assertNotEquals(null, upsertCall, 'Leads with an email are upserted');
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(upsertCall.getBody());
        Map<String, Object> record = (Map<String, Object>) ((List<Object>) body.get('data'))[0];
        System.assertEquals('Lovelace', record.get('Last_Name'));
        System.assertEquals(250, record.get('No_of_Employees'));
        System.assertEquals(true, record.get('Email_Opt_Out'));
        System.assertEquals('2026-12-01', record.get('Follow_Up'));
        System.assertEquals(2, ((List<Object>) record.get('Interests')).size());
        System.assert(!record.containsKey('Owner'), 'Lookups are not written');
        System.assert(!record.containsKey('Created_Time'), 'Read-only fields are not written');
        System.assertEquals('Email', ((List<Object>) body.get('duplicate_check_fields'))[0]);

        System.assertEquals('z-2', linkedId('zoho', 'Lead'));
        System.assertEquals(1, warningLogs());
        System.assertEquals(0, errorLogs());
    }

    @isTest
    static void zoho_dealWithoutEmail_isCreated() {
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Zoho', 'Deal', new Map<String, Object>{ 'Last Name' => 'Big deal' }, 'CREATE'));
        Test.stopTest();

        HttpRequest create = sentTo('/crm/v2/Deals', null);
        System.assertEquals('POST', create.getMethod());
        System.assert(!create.getEndpoint().contains('upsert'));
        System.assertEquals('z-2', linkedId('zoho', 'Deal'));
    }

    @isTest
    static void zoho_linkedRecord_isUpdatedInPlace() {
        link('zoho', 'Lead', 'z-1');
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Zoho', 'Lead', new Map<String, Object>{ 'Last Name' => 'Byron' }, 'UPDATE'));
        Test.stopTest();

        HttpRequest put = sentTo('/crm/v2/Leads/z-1', null);
        System.assertEquals('PUT', put.getMethod());
        System.assertEquals('z-1', linkedId('zoho', 'Lead'));
    }

    @isTest
    static void zoho_recordDeletedInZoho_isCreatedAgain() {
        link('zoho', 'Lead', 'z-1');
        zohoUpdateNotFound = true;
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Zoho', 'Lead', new Map<String, Object>{ 'Last Name' => 'Byron' }, 'UPDATE'));
        Test.stopTest();

        System.assertEquals('z-2', linkedId('zoho', 'Lead'));
        System.assertEquals(0, errorLogs());
    }

    @isTest
    static void zoho_delete_removesRecordAndLink() {
        link('zoho', 'Lead', 'z-1');
        Test.setMock(HttpCalloutMock.class, new SyncMock());
        Test.startTest();
        run(request('Zoho', 'Lead', new Map<String, Object>(), 'DELETE'));
        Test.stopTest();

        System.assertEquals('DELETE', sentTo('/crm/v2/Leads/z-1', null).getMethod());
        System.assertEquals(null, linkedId('zoho', 'Lead'));
    }

    @isTest
    static void zoho_moduleNamesAndBase() {
        System.assertEquals('Leads', CRMCalloutQueueable.zohoModule('Lead'));
        System.assertEquals('Contacts', CRMCalloutQueueable.zohoModule('contact'));
        System.assertEquals('Accounts', CRMCalloutQueueable.zohoModule('Company'));
        System.assertEquals('Deals', CRMCalloutQueueable.zohoModule('Opportunity'));
        System.assertEquals('Tasks', CRMCalloutQueueable.zohoModule('Task'));
        System.assertEquals('Invoices', CRMCalloutQueueable.zohoModule('Invoice'));
        System.assert(CRMCalloutQueueable.zohoBase().startsWith('https://'), CRMCalloutQueueable.zohoBase());
        System.assertEquals('contacts', CRMCalloutQueueable.hubSpotObjectType('Lead'));
        System.assertEquals('deals', CRMCalloutQueueable.hubSpotObjectType('Deal'));
    }

    // ------------------------------------------------------------------
    // Sync service: record info, connected CRMs only, unchanged updates skipped
    // ------------------------------------------------------------------
    @isTest
    static void syncService_onlyConnectedCrms_andChangedFields() {
        insert new Integration_Field_Mapping__c(Salesforce_Object__c = 'Lead', Salesforce_Field__c = 'Email',
            CRM_Field__c = 'Email', CRM_Object__c = 'Contact', Provider__c = 'HubSpot');
        Lead lead = [SELECT Id, FirstName, LastName, Email, Company FROM Lead WHERE Id = :testLead().Id];
        Test.setMock(HttpCalloutMock.class, new SyncMock());

        Test.startTest();
        // Not connected: nothing is sent.
        IntegrationSyncService.handleInsert('Lead', new List<Lead>{ lead });
        System.assertEquals(0, IntegrationSyncService.lastRequests.size(), 'HubSpot is not connected yet');

        insert new Integration_Status__c(Name = 'hubspot', Provider__c = 'hubspot', Is_Connected__c = true);
        IntegrationSyncService.handleInsert('Lead', new List<Lead>{ lead });
        System.assertEquals(1, IntegrationSyncService.lastRequests.size());
        IntegrationSyncService.CRMCalloutRequest r = IntegrationSyncService.lastRequests[0];
        System.assertEquals(lead.Id, r.recordId);
        System.assertEquals('Lead', r.sfObject);
        System.assertEquals('Ada Lovelace', r.recordName);

        // Only Company changed: Email (the mapped field) did not, so no update is sent.
        Lead changedCompany = lead.clone(true);
        changedCompany.Company = 'Other';
        IntegrationSyncService.handleUpdate('Lead', new List<Lead>{ changedCompany }, new Map<Id, SObject>{ lead.Id => lead });
        System.assertEquals(0, IntegrationSyncService.lastRequests.size(), 'Unmapped change is not synced');

        // Email changed in case only: still a change.
        Lead changedEmail = lead.clone(true);
        changedEmail.Email = 'ADA@example.com';
        IntegrationSyncService.handleUpdate('Lead', new List<Lead>{ changedEmail }, new Map<Id, SObject>{ lead.Id => lead });
        System.assertEquals(1, IntegrationSyncService.lastRequests.size(), 'Mapped change is synced');
        Test.stopTest();
    }
}
