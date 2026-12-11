@IsTest
private class LeadActionRestControllerTest {

    private static final String BASE_URI = '/services/apexrest/react/leads/actions/';

    private static void setRequest(String method, String route, String body) {
        RestRequest request = new RestRequest();
        request.requestURI = BASE_URI + route;
        request.httpMethod = method;
        if (body != null) {
            request.requestBody = Blob.valueOf(body);
        }
        RestContext.request = request;
        RestContext.response = new RestResponse();
        
    }

    private static Object responseBody() {
        return JSON.deserializeUntyped(RestContext.response.responseBody.toString());
    }

    private static Map<String, Object> responseMap() {
        return (Map<String, Object>) responseBody();
    }

       private static List<Lead> insertLeads(Integer count, String prefix) {
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < Math.max(count, 2); i++) {
            leads.add(new Lead(
                FirstName = 'Test',
                LastName = prefix + ' ' + i,
                Company = prefix + ' Company ' + i,
                Email = prefix.toLowerCase().replaceAll('[^a-z0-9]', '') + i + '@leadaction.test',
                Status = 'Open - Not Contacted',
                LeadSource = 'Web'
            ));
        }
        insert leads;
        return leads;
    }

    private static User createUser(String key, Boolean canDelete) {
        User newUser = new User(
            FirstName = 'Lead',
            LastName = 'Action ' + key,
            Alias = ('la' + key).left(8),
            Email = 'leadaction' + key + '@leadaction.test',
            Username = 'leadaction' + key + System.currentTimeMillis() + '@leadaction.test',
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = UserInfo.getProfileId()
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert newUser;
        }
        if (canDelete != null) {
            insert new User_Button_Access__c(
                SetupOwnerId = newUser.Id,
                Create_Access__c = true,
                Edit_Access__c = false,
                Delete_Access__c = canDelete
            );
        }
        return newUser;
    }


    @IsTest
    static void getAccessReturnsButtonAccessFromCustomSetting() {
        User user = createUser('access', true);

        System.runAs(user) {
            setRequest('GET', 'access', null);
            Test.startTest();
            LeadActionRestController.get();
            Test.stopTest();
        }

        Assert.areEqual(200, RestContext.response.statusCode);
        Map<String, Object> access = responseMap();
        Assert.areEqual(true, access.get('canCreate'), 'canCreate should come from the custom setting');
        Assert.areEqual(false, access.get('canEdit'), 'canEdit should come from the custom setting');
        Assert.areEqual(true, access.get('canDelete'), 'canDelete should come from the custom setting');
        Assert.areEqual(
            'application/json; charset=UTF-8',
            RestContext.response.headers.get('Content-Type')
        );
    }

    @IsTest
    static void getSummaryReturnsTheLead() {
        Lead lead = insertLeads(2, 'Summary')[0];

        setRequest('GET', 'summary/' + lead.Id, null);
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode);
        Map<String, Object> summary = responseMap();
        Assert.areEqual(String.valueOf(lead.Id), summary.get('Id'));
        Assert.areEqual(lead.Company, summary.get('Company'));
    }

    @IsTest
    static void getSummaryWithInvalidIdReturns400() {
        setRequest('GET', 'summary/not-an-id', null);
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.isNotNull(responseMap().get('message'), 'The error message should be returned');
    }

    @IsTest
    static void getContactsReturnsOnlyThatAccountsContacts() {
        Account account = new Account(Name = 'Contacts Account');
        Account otherAccount = new Account(Name = 'Other Account');
        insert new List<Account>{ account, otherAccount };
        insert new List<Contact>{
            new Contact(LastName = 'Bravo', AccountId = account.Id),
            new Contact(LastName = 'Alpha', AccountId = account.Id),
            new Contact(LastName = 'Elsewhere', AccountId = otherAccount.Id)
        };

        setRequest('GET', 'contacts/' + account.Id, null);
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode);
        List<Object> contacts = (List<Object>) responseBody();
        Assert.areEqual(2, contacts.size(), 'Only the account\'s own contacts should be returned');
        Assert.areEqual('Alpha', ((Map<String, Object>) contacts[0]).get('Name'), 'Contacts are sorted by name');
    }

    @IsTest
    static void getAccountsSearchesByName() {
        insert new List<Account>{
            new Account(Name = 'Acme Labs'),
            new Account(Name = 'Acme Corp'),
            new Account(Name = 'Globex')
        };

        // The query string in the URI must not become part of the route.
        setRequest('GET', 'accounts?q=acme', null);
        RestContext.request.addParameter('q', ' acme ');
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode);
        List<Object> accounts = (List<Object>) responseBody();
        Assert.areEqual(2, accounts.size(), 'Only accounts matching the search should be returned');
        Assert.areEqual('Acme Corp', ((Map<String, Object>) accounts[0]).get('Name'), 'Accounts are sorted by name');
        Assert.areEqual('Acme Labs', ((Map<String, Object>) accounts[1]).get('Name'));
    }

    @IsTest
    static void getAccountsWithBlankSearchReturnsEmptyList() {
        insert new Account(Name = 'Should Not Be Returned');

        setRequest('GET', 'accounts', null);
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode);
        Assert.areEqual(0, ((List<Object>) responseBody()).size());
    }

    @IsTest
    static void getUnknownRouteReturns404() {
        setRequest('GET', 'nope', null);
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(404, RestContext.response.statusCode);
        Assert.areEqual('Unknown Lead action route.', responseMap().get('message'));
    }

    @IsTest
    static void getWithUriOutsideTheEndpointReturns404() {
        setRequest('GET', '', null);
        RestContext.request.requestURI = '/services/apexrest/something/else';
        RestContext.response = null; // respond() must create the response itself
        Test.startTest();
        LeadActionRestController.get();
        Test.stopTest();

        Assert.areEqual(404, RestContext.response.statusCode);
    }

    @IsTest
    static void deleteWithAccessDeletesTheLeads() {
        User user = createUser('deleter', true);

        System.runAs(user) {
            List<Lead> leads = insertLeads(3, 'Delete');
            List<Id> idsToDelete = new List<Id>{ leads[0].Id, leads[1].Id };

            setRequest('POST', 'delete', JSON.serialize(new Map<String, Object>{ 'ids' => idsToDelete }));
            Test.startTest();
            LeadActionRestController.post();
            Test.stopTest();

            Assert.areEqual(200, RestContext.response.statusCode);
            Assert.areEqual(true, responseMap().get('success'));
            Assert.areEqual(0, [SELECT COUNT() FROM Lead WHERE Id IN :idsToDelete], 'Selected leads should be deleted');
            Assert.areEqual(1, [SELECT COUNT() FROM Lead WHERE Id = :leads[2].Id], 'Unselected lead should remain');
        }
    }

    @IsTest
    static void deleteWithoutAccessReturns403AndKeepsTheLeads() {
        User user = createUser('nodelete', false);

        System.runAs(user) {
            List<Lead> leads = insertLeads(2, 'Keep');

            setRequest('POST', 'delete', JSON.serialize(new Map<String, Object>{ 'ids' => new List<Id>{ leads[0].Id } }));
            Test.startTest();
            LeadActionRestController.post();
            Test.stopTest();

            Assert.areEqual(403, RestContext.response.statusCode);
            Assert.areEqual('You do not have permission to delete Leads.', responseMap().get('message'));
            Assert.areEqual(2, [SELECT COUNT() FROM Lead WHERE Id IN :leads], 'No lead should be deleted');
        }
    }

    @IsTest
    static void deleteWithNoIdsReturns400() {
        User user = createUser('emptydel', true);

        System.runAs(user) {
            setRequest('POST', 'delete', '{"ids": []}');
            Test.startTest();
            LeadActionRestController.post();
            Test.stopTest();
        }

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.areEqual('Select at least one Lead to delete.', responseMap().get('message'));
    }

    // ------------------------------------------------------------------ POST convert

    @IsTest
    static void convertCreatesNewAccountWithoutOpportunity() {
        Lead lead = insertLeads(2, 'Convert New')[0];

        setRequest('POST', 'convert', JSON.serialize(new Map<String, Object>{
            'leadId' => lead.Id,
            'accountOption' => 'new',
            'contactOption' => 'new'
        }));
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode, String.valueOf(responseBody()));
        Lead converted = [
            SELECT IsConverted, ConvertedAccountId, ConvertedOpportunityId
            FROM Lead WHERE Id = :lead.Id
        ];
        Assert.isTrue(converted.IsConverted, 'Lead should be converted');
        Assert.areEqual(String.valueOf(converted.ConvertedAccountId), responseMap().get('accountId'));
        Assert.isNull(converted.ConvertedOpportunityId, 'No opportunity should be created');
    }

    @IsTest
    static void convertIntoExistingAccountAndContactWithOpportunity() {
        Account account = new Account(Name = 'Existing Customer');
        insert account;
        Contact contact = new Contact(LastName = 'Existing Contact', AccountId = account.Id);
        insert contact;
        Lead lead = insertLeads(2, 'Convert Existing')[0];

        setRequest('POST', 'convert', JSON.serialize(new Map<String, Object>{
            'leadId' => lead.Id,
            'accountOption' => 'existing',
            'contactOption' => 'existing',
            'existingAccountId' => account.Id,
            'existingContactId' => contact.Id,
            'createOpportunity' => true,
            'opportunityName' => 'Expansion Deal'
        }));
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode, String.valueOf(responseBody()));
        Assert.areEqual(String.valueOf(account.Id), responseMap().get('accountId'));
        Lead converted = [
            SELECT IsConverted, ConvertedContactId, ConvertedOpportunity.Name
            FROM Lead WHERE Id = :lead.Id
        ];
        Assert.isTrue(converted.IsConverted);
        Assert.areEqual(contact.Id, converted.ConvertedContactId, 'The existing contact should be used');
        Assert.areEqual('Expansion Deal', converted.ConvertedOpportunity.Name);
    }

    @IsTest
    static void convertWithMissingLeadReturns400() {
        setRequest('POST', 'convert', '{"accountOption": "new", "contactOption": "new"}');
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.isNotNull(responseMap().get('message'));
    }

    @IsTest
    static void exportSavesTheCsvFile() {
        setRequest('POST', 'export', JSON.serialize(new Map<String, Object>{
            'fileName' => 'Lead_Export_2026.csv',
            'csvContent' => 'Name,Company\nTest,Acme'
        }));
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode, String.valueOf(responseBody()));
        Assert.areEqual(true, responseMap().get('success'));
        ContentVersion file = [
            SELECT Title, VersionData FROM ContentVersion WHERE PathOnClient = 'Lead_Export_2026.csv'
        ];
        Assert.areEqual('Lead_Export_2026', file.Title, 'The .csv extension is dropped from the title');
        Assert.areEqual('Name,Company\nTest,Acme', file.VersionData.toString());
    }

    @IsTest
    static void exportRejectsAnUnsafeFileName() {
        setRequest('POST', 'export', JSON.serialize(new Map<String, Object>{
            'fileName' => '../leads.csv',
            'csvContent' => 'Name\nTest'
        }));
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.areEqual('A valid CSV file name is required.', responseMap().get('message'));
        Assert.areEqual(0, [SELECT COUNT() FROM ContentVersion WHERE PathOnClient = '../leads.csv']);
    }

    @IsTest
    static void exportRequiresCsvContent() {
        setRequest('POST', 'export', '{"fileName": "empty.csv", "csvContent": "  "}');
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.areEqual('CSV content is required.', responseMap().get('message'));
    }

    @IsTest
    static void postUnknownRouteReturns404() {
        setRequest('POST', 'archive', '{}');
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(404, RestContext.response.statusCode);
        Assert.areEqual('Unknown Lead action route.', responseMap().get('message'));
    }

    @IsTest
    static void postWithInvalidJsonReturns400() {
        setRequest('POST', 'delete', 'not json');
        Test.startTest();
        LeadActionRestController.post();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.isNotNull(responseMap().get('message'));
    }
}
