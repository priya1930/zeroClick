/**
 * Class Name      : IntegrationSyncServiceTest
 * Author          : Avantika Dataulia
 * Created Date    : July 27, 2026
 * Last Modified On: Oct 28, 2026
 * Description     : Test class for IntegrationSyncService Class
 *                   Oct 28, 2026: callout mock added, tests for multiple mappings / no mappings.
 */
@isTest
private class IntegrationSyncServiceTest {

    private class OkMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {
            HttpResponse res = new HttpResponse();
            res.setHeader('Content-Type', 'application/json');
            res.setStatusCode(200);
            res.setBody('{"results":[{"name":"email","label":"Email"},{"name":"firstname","label":"First Name"},{"name":"lastname","label":"Last Name"}]}');
            return res;
        }
    }

    @testSetup
    static void setupLeadData(){
        List<Lead> objLead = new List<Lead>();
        for(Integer i = 0; i < 4; i++) {
            Lead l = new Lead();
            l.FirstName = 'Salesforce' + i;
            l.LastName  = 'Codes' + i;
            l.Company   = 'salesforcecodes' + i;
            l.LeadSource = 'Website';
            l.Status    = 'Contacted';
            objLead.add(l);
        }
        insert objLead;

        insert new Integration_Field_Mapping__c( Salesforce_Object__c = 'Lead', Salesforce_Field__c  = 'Company',  CRM_Field__c = 'email',
                                                CRM_Object__c = 'Contact', Provider__c  = 'Hubspot' );
        // Nov 13, 2026: only connected CRMs receive sync requests.
        insert new Integration_Status__c(Name = 'hubspot', Provider__c = 'hubspot', Is_Connected__c = true);
    }

    @isTest
    static void handleInsertTest(){
        Test.setMock(HttpCalloutMock.class, new OkMock());
        List<Lead> newLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead ];

        Test.startTest();
        IntegrationSyncService.handleInsert('Lead', newLead);
        Test.stopTest();

        System.assertEquals(newLead.size(), IntegrationSyncService.lastRequests.size(), 'One request per lead');
        System.assertEquals('CREATE', IntegrationSyncService.lastRequests[0].operation);
    }

    @isTest
    static void handleInsertContactFullNameTest(){
        Test.setMock(HttpCalloutMock.class, new OkMock());
        insert new Integration_Field_Mapping__c(
            Salesforce_Object__c = 'Contact', Salesforce_Field__c = 'Full Name',
            CRM_Field__c = 'full_name', CRM_Object__c = 'Contact', Provider__c = 'Hubspot');

        Contact con = new Contact(FirstName = 'John', LastName = 'Doe');
        insert con;
        List<Contact> contacts = [SELECT Id, FirstName, LastName FROM Contact WHERE Id = :con.Id];

        Test.startTest();
        IntegrationSyncService.handleInsert('Contact', contacts);
        Test.stopTest();

        System.assertEquals('John Doe', IntegrationSyncService.lastRequests[0].payload.get('full_name'));
    }

    @isTest
    static void allMappingsAreSentTest(){
        Test.setMock(HttpCalloutMock.class, new OkMock());
        insert new List<Integration_Field_Mapping__c>{
            new Integration_Field_Mapping__c(Salesforce_Object__c = 'Contact', Salesforce_Field__c = 'First Name',
                CRM_Field__c = 'First Name', CRM_Object__c = 'Contact', Provider__c = 'HubSpot'),
            new Integration_Field_Mapping__c(Salesforce_Object__c = 'Contact', Salesforce_Field__c = 'LastName',
                CRM_Field__c = 'Last Name', CRM_Object__c = 'Contact', Provider__c = 'HubSpot'),
            new Integration_Field_Mapping__c(Salesforce_Object__c = 'Contact', Salesforce_Field__c = 'Email',
                CRM_Field__c = 'Email', CRM_Object__c = 'Contact', Provider__c = 'HubSpot')
        };
        Contact con = new Contact(FirstName = 'Jane', LastName = 'Roe', Email = 'jane@example.com');
        insert con;
        List<Contact> contacts = [SELECT Id, FirstName, LastName, Email FROM Contact WHERE Id = :con.Id];

        Test.startTest();
        IntegrationSyncService.handleUpdate('Contact', contacts, null);
        Test.stopTest();

        Map<String, Object> payload = IntegrationSyncService.lastRequests[0].payload;
        System.assertEquals(3, payload.size(), 'All three mappings should be in the payload');
        System.assertEquals('Jane', payload.get('First Name'));
        System.assertEquals('Roe', payload.get('Last Name'));
        System.assertEquals('jane@example.com', payload.get('Email'));
        System.assertEquals('UPDATE', IntegrationSyncService.lastRequests[0].operation);
    }

    @isTest
    static void noMappingsNoRequestsTest(){
        Account acc = new Account(Name = 'No Mapping Co');
        insert acc;

        Test.startTest();
        IntegrationSyncService.handleInsert('Account', new List<Account>{ acc });
        Test.stopTest();

        System.assertEquals(0, IntegrationSyncService.lastRequests.size());
    }

    @isTest
    static void handleUpdateTest() {
        Test.setMock(HttpCalloutMock.class, new OkMock());
        Lead lead = new Lead(FirstName = 'John', LastName = 'Doe', Company = 'ABC Technologies', Status = 'Open - Not Contacted',Email = 'john@test.com');
        insert lead;

        Lead oldLead = [SELECT Id, Status, Company, Email FROM Lead WHERE Id = :lead.Id];
        lead.Status = 'Working - Contacted';
        lead.Company = 'XYZ Technologies';
        update lead;
        Lead updatedLead = [ SELECT Id, Status, Company, Email FROM Lead WHERE Id = :lead.Id];

        Test.startTest();
        IntegrationSyncService.handleUpdate('Lead', new List<SObject>{ updatedLead }, new Map<Id, SObject>{ oldLead.Id => oldLead });
        Test.stopTest();

        Assert.areEqual('Working - Contacted', updatedLead.Status );
        Assert.areEqual('XYZ Technologies', IntegrationSyncService.lastRequests[0].payload.get('email'));
    }

    @isTest
    static void handleUpdate_GetValueByLabelMethodTest(){
        Test.setMock(HttpCalloutMock.class, new OkMock());
        insert new Integration_Field_Mapping__c(
            Salesforce_Object__c = 'Contact', Salesforce_Field__c = 'Last Name',
            CRM_Field__c = 'last_name', CRM_Object__c = 'Contact', Provider__c = 'Hubspot');

        Contact con = new Contact(LastName = 'Smith');
        insert con;
        List<Contact> contacts = [SELECT Id, LastName FROM Contact WHERE Id = :con.Id];

        Test.startTest();
        IntegrationSyncService.handleInsert('Contact', contacts);
        Test.stopTest();

        System.assertEquals('Smith', IntegrationSyncService.lastRequests[0].payload.get('last_name'));
    }

    @isTest
    static void handleDeleteTest(){
        Test.setMock(HttpCalloutMock.class, new OkMock());
        List<Lead> newLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead Where Company LIKE 'salesforcecodes%' Limit 1];

        Test.startTest();
        IntegrationSyncService.handleDelete('Lead', newLead);
        Test.stopTest();

        List<Lead> latestLeadList = [Select ID from Lead Where Id = :newLead[0].Id];
        Assert.areEqual(1, latestLeadList.size(), 'Lead should still exist since handleDelete does not perform DML');
        Assert.areEqual('DELETE', IntegrationSyncService.lastRequests[0].operation);
    }

    @isTest
    static void handleUndeleteTest(){
        Test.setMock(HttpCalloutMock.class, new OkMock());
        List<Lead> newLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead Where Company LIKE 'salesforcecodes%' Limit 1];

        Test.startTest();
        IntegrationSyncService.handleUndelete('Lead', newLead);
        Test.stopTest();

        List<Lead> latestLeadList = [Select ID from Lead Where Id = :newLead[0].Id];
        Assert.areEqual(1, latestLeadList.size());
    }
}