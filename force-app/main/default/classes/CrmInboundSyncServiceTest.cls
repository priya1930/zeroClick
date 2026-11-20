@isTest
private class CrmInboundSyncServiceTest {

    /** Answers like HubSpot, Zoho and Monday, routed by URL and body. */
    private class CrmMock implements HttpCalloutMock {
        Integer zohoStatus = 200;
        Integer hubSpotSearchStatus = 200;
        String hubSpotCompany = 'HubCo';

        public HttpResponse respond(HttpRequest req) {
            String url = req.getEndpoint();
            String body = req.getBody() == null ? '' : req.getBody();
            HttpResponse res = new HttpResponse();
            res.setStatusCode(200);
            res.setHeader('Content-Type', 'application/json');

            if (url.contains('/crm/v3/properties/')) {
                res.setBody('{"results":[{"name":"firstname","label":"First Name"},{"name":"lastname","label":"Last Name"},'
                    + '{"name":"email","label":"Email"},{"name":"company","label":"Company Name"}]}');
            } else if (url.contains('/crm/v3/objects/contacts/search')) {
                res.setStatusCode(hubSpotSearchStatus);
                res.setBody(hubSpotSearchStatus == 200
                    ? '{"total":1,"results":[{"id":"501","properties":{"firstname":"Hub","lastname":"Spot",'
                        + '"email":"hub@example.com","company":"' + hubSpotCompany + '","lastmodifieddate":"2026-11-18T10:00:00.000Z"}}]}'
                    : '{"status":"error","message":"Server error"}');
            } else if (url.contains('/crm/v2/settings/fields')) {
                res.setBody('{"fields":[{"api_name":"First_Name","field_label":"First Name"},'
                    + '{"api_name":"Last_Name","field_label":"Last Name"},{"api_name":"Email","field_label":"Email"},'
                    + '{"api_name":"Company","field_label":"Company"},{"api_name":"Owner","field_label":"Lead Owner"}]}');
            } else if (url.contains('/crm/v2/Leads')) {
                res.setStatusCode(zohoStatus);
                res.setBody(zohoStatus == 200
                    ? '{"data":[{"id":"9001","First_Name":"Zo","Last_Name":"Ho","Email":"zoho@example.com",'
                        + '"Company":"ZohoCo"}],"info":{"more_records":false}}'
                    : '');
            } else if (url.contains('monday.com') && body.contains('boards (limit')) {
                res.setBody('{"data":{"boards":[{"id":"111","name":"Leads"}]}}');
            } else if (url.contains('monday.com') && body.contains('items_page')) {
                res.setBody('{"data":{"boards":[{"items_page":{"cursor":null,"items":['
                    + '{"id":"777","name":"Mon Day","updated_at":"2099-01-01T00:00:00Z","column_values":['
                    + '{"text":"monday@example.com","column":{"title":"Email"}},{"text":"MonCo","column":{"title":"Company"}}]},'
                    + '{"id":"778","name":"Old Item","updated_at":"2000-01-01T00:00:00Z","column_values":[]}]}}]}}');
            } else {
                res.setStatusCode(404);
                res.setBody('{"message":"not mocked"}');
            }
            return res;
        }
    }

    @TestSetup
    static void setup() {
        insert new List<Integration_Status__c>{
            new Integration_Status__c(Name = 'hubspot', Is_Connected__c = true),
            new Integration_Status__c(Name = 'monday', Is_Connected__c = true),
            new Integration_Status__c(Name = 'zoho', Is_Connected__c = true)
        };
        OAuthTokenService.saveTokens('hubspot', 'hub-token', 'hub-refresh');
        OAuthTokenService.saveTokens('monday', 'monday-token', null);
        OAuthTokenService.saveTokens('zoho', 'zoho-token', 'zoho-refresh');

        List<Integration_Field_Mapping__c> mappings = new List<Integration_Field_Mapping__c>();
        for (List<String> m : new List<List<String>>{
            new List<String>{ 'HubSpot', 'First Name', 'First Name' },
            new List<String>{ 'HubSpot', 'Last Name', 'Last Name' },
            new List<String>{ 'HubSpot', 'Email', 'Email' },
            new List<String>{ 'HubSpot', 'Company', 'Company Name' },
            new List<String>{ 'Zoho', 'First Name', 'First Name' },
            new List<String>{ 'Zoho', 'Last Name', 'Last Name' },
            new List<String>{ 'Zoho', 'Email', 'Email' },
            new List<String>{ 'Zoho', 'Company', 'Company' },
            new List<String>{ 'Monday', 'Full Name', 'Name' },
            new List<String>{ 'Monday', 'Email', 'Email' },
            new List<String>{ 'Monday', 'Company', 'Company' }
        }) {
            mappings.add(new Integration_Field_Mapping__c(Provider__c = m[0], Salesforce_Object__c = 'Lead',
                CRM_Object__c = 'Lead', Salesforce_Field__c = m[1], CRM_Field__c = m[2]));
        }
        insert mappings;
    }

    private static Lead leadByEmail(String email) {
        return [SELECT Id, FirstName, LastName, Company, Email FROM Lead WHERE Email = :email];
    }

    @isTest
    static void pull_createsLeadsFromAllThreeCrms() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        CrmInboundSyncService service = new CrmInboundSyncService();

        Test.startTest();
        service.run();
        Test.stopTest();

        System.assertEquals(3, service.createdCount);
        Lead hub = leadByEmail('hub@example.com');
        System.assertEquals('Hub', hub.FirstName);
        System.assertEquals('Spot', hub.LastName);
        System.assertEquals('HubCo', hub.Company);
        Lead zoho = leadByEmail('zoho@example.com');
        System.assertEquals('ZohoCo', zoho.Company);
        Lead monday = leadByEmail('monday@example.com');
        System.assertEquals('Mon', monday.FirstName);
        System.assertEquals('Day', monday.LastName);
        System.assertEquals('MonCo', monday.Company);
        // The Monday item older than the last pull is not read.
        System.assertEquals(0, [SELECT COUNT() FROM Lead WHERE LastName = 'Item']);

        // Each Lead is linked to its CRM record.
        Map<String, String> crmIdByProvider = new Map<String, String>();
        for (CRM_Sync_Link__c link : [SELECT Provider__c, CRM_Record_Id__c FROM CRM_Sync_Link__c WITH SYSTEM_MODE]) {
            crmIdByProvider.put(link.Provider__c, link.CRM_Record_Id__c);
        }
        System.assertEquals('501', crmIdByProvider.get('hubspot'));
        System.assertEquals('9001', crmIdByProvider.get('zoho'));
        System.assertEquals('777', crmIdByProvider.get('monday'));

        // The next pull starts from this one.
        for (Integration_Status__c status : [SELECT Name, Last_Inbound_Sync__c FROM Integration_Status__c]) {
            System.assertNotEquals(null, status.Last_Inbound_Sync__c, status.Name);
        }

        // New Leads go on to the other CRMs, never back to the one they came from.
        Map<Id, String> sourceByLead = new Map<Id, String>{ hub.Id => 'hubspot', zoho.Id => 'zoho', monday.Id => 'monday' };
        System.assertEquals(6, CrmInboundSyncService.lastOutbound.size());
        for (IntegrationSyncService.CRMCalloutRequest request : CrmInboundSyncService.lastOutbound) {
            System.assertNotEquals(sourceByLead.get(request.recordId), request.provider.toLowerCase());
        }
    }

    @isTest
    static void crmRecordWithoutCompany_getsNotProvided() {
        CrmMock mock = new CrmMock();
        mock.hubSpotCompany = '';
        Test.setMock(HttpCalloutMock.class, mock);

        Test.startTest();
        new CrmInboundSyncService().run();
        Test.stopTest();

        System.assertEquals('Not Provided', leadByEmail('hub@example.com').Company);
    }

    @isTest
    static void existingLead_isMatchedByEmailAndUpdated() {
        Lead existing = new Lead(LastName = 'Old', Company = 'OldCo', Email = 'zoho@example.com');
        insert existing;
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        CrmInboundSyncService service = new CrmInboundSyncService();

        Test.startTest();
        service.run();
        Test.stopTest();

        System.assertEquals(1, [SELECT COUNT() FROM Lead WHERE Email = 'zoho@example.com']);
        Lead zoho = leadByEmail('zoho@example.com');
        System.assertEquals(existing.Id, zoho.Id);
        System.assertEquals('ZohoCo', zoho.Company);
        System.assertEquals('Zo', zoho.FirstName);
        System.assertEquals('Ho', zoho.LastName);
        System.assertEquals(1, service.updatedCount);
        System.assertEquals(2, service.createdCount);
    }

    @isTest
    static void unchangedLead_isNotUpdated() {
        insert new Lead(FirstName = 'Zo', LastName = 'Ho', Company = 'ZohoCo', Email = 'zoho@example.com');
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        CrmInboundSyncService service = new CrmInboundSyncService();

        Test.startTest();
        service.run();
        Test.stopTest();

        System.assertEquals(0, service.updatedCount);
        System.assertEquals(1, [SELECT COUNT() FROM Lead WHERE Email = 'zoho@example.com']);
    }

    @isTest
    static void zohoNotModified_createsNothingFromZoho() {
        CrmMock mock = new CrmMock();
        mock.zohoStatus = 304;
        Test.setMock(HttpCalloutMock.class, mock);
        CrmInboundSyncService service = new CrmInboundSyncService();

        Test.startTest();
        service.run();
        Test.stopTest();

        System.assertEquals(0, [SELECT COUNT() FROM Lead WHERE Email = 'zoho@example.com']);
        System.assertNotEquals(null, Integration_Status__c.getValues('zoho').Last_Inbound_Sync__c);
    }

    @isTest
    static void failingCrm_isLoggedAndPulledAgainNextTime() {
        CrmMock mock = new CrmMock();
        mock.hubSpotSearchStatus = 500;
        Test.setMock(HttpCalloutMock.class, mock);
        CrmInboundSyncService service = new CrmInboundSyncService();

        Test.startTest();
        service.run();
        Test.stopTest();

        System.assertEquals(0, [SELECT COUNT() FROM Lead WHERE Email = 'hub@example.com']);
        System.assertEquals(1, [SELECT COUNT() FROM Lead WHERE Email = 'zoho@example.com']);
        System.assertEquals(null, Integration_Status__c.getValues('hubspot').Last_Inbound_Sync__c);
        System.assert([SELECT COUNT() FROM Generic_Log__c WHERE Class_Name__c = 'CrmInboundSyncService'] > 0);
    }

    @isTest
    static void notConnectedCrm_isNotPulled() {
        Integration_Status__c hubspot = Integration_Status__c.getValues('hubspot');
        hubspot.Is_Connected__c = false;
        update hubspot;
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        CrmInboundSyncService service = new CrmInboundSyncService();

        Test.startTest();
        service.run();
        Test.stopTest();

        System.assertEquals(0, [SELECT COUNT() FROM Lead WHERE Email = 'hub@example.com']);
        System.assertEquals(2, service.createdCount);
    }

    @isTest
    static void toSalesforce_convertsCrmValues() {
        Map<String, SObjectField> f = Schema.SObjectType.Lead.fields.getMap();
        System.assertEquals('a@b.com', CrmInboundSyncService.toSalesforce(f.get('email').getDescribe(), ' a@b.com '));
        System.assertEquals(25, CrmInboundSyncService.toSalesforce(f.get('numberofemployees').getDescribe(), '25.0'));
        System.assertEquals(1500.5, CrmInboundSyncService.toSalesforce(f.get('annualrevenue').getDescribe(), '$1,500.50'));
        System.assertEquals(true, CrmInboundSyncService.toSalesforce(f.get('hasoptedoutofemail').getDescribe(), 'Yes'));
        System.assertEquals('Acme', CrmInboundSyncService.toSalesforce(f.get('company').getDescribe(),
            new Map<String, Object>{ 'name' => 'Acme', 'id' => '1' }));
        System.assertEquals('A;B', CrmInboundSyncService.toSalesforce(f.get('company').getDescribe(), new List<Object>{ 'A', 'B' }));
        System.assertEquals(null, CrmInboundSyncService.toSalesforce(f.get('company').getDescribe(), '   '));
        System.assertEquals(null, CrmInboundSyncService.toSalesforce(f.get('ownerid').getDescribe(), 'someone'));
        System.assertEquals(Datetime.newInstanceGmt(2026, 11, 18, 10, 5, 0), CrmInboundSyncService.mondayTime('2026-11-18T10:05:00Z'));
        System.assertEquals(null, CrmInboundSyncService.mondayTime('not a date'));
    }

    @isTest
    static void scheduler_schedulesAndStops() {
        Test.setMock(HttpCalloutMock.class, new CrmMock());
        Test.startTest();
        List<Id> ids = CrmInboundSyncScheduler.scheduleEvery15Minutes();
        System.assertEquals(4, ids.size());
        String pattern = CrmInboundSyncScheduler.JOB_NAME + '%';
        System.assertEquals(4, [SELECT COUNT() FROM CronTrigger WHERE CronJobDetail.Name LIKE :pattern]);
        // Scheduling again replaces the jobs instead of adding more.
        CrmInboundSyncScheduler.scheduleEvery15Minutes();
        System.assertEquals(4, [SELECT COUNT() FROM CronTrigger WHERE CronJobDetail.Name LIKE :pattern]);
        new CrmInboundSyncScheduler().execute(null);
        System.assertEquals(4, CrmInboundSyncScheduler.unschedule());
        Test.stopTest();
        System.assertEquals(0, [SELECT COUNT() FROM CronTrigger WHERE CronJobDetail.Name LIKE :pattern]);
    }
}
