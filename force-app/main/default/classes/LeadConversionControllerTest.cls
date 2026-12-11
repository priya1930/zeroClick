@IsTest
private class LeadConversionControllerTest {

    private static Lead createLead(String suffix) {

        Lead companion = new Lead(
            FirstName = 'Companion',
            LastName = 'Lead ' + suffix,
            Company = 'Companion Company ' + suffix,
            Status = 'Open - Not Contacted'
        );

        Lead l = new Lead(
            FirstName = 'Test',
            LastName = 'Lead ' + suffix,
            Company = 'Test Company ' + suffix,
            Email = 'lead' + suffix + '@test.com',
            Phone = '9999999999',
            Status = 'Open - Not Contacted',
            Rating = 'Hot',
            LeadSource = 'Web',
            AnnualRevenue = 100000
        );

        insert new List<Lead>{ l, companion };
        return l;
    }


    @IsTest
    static void testGetOrgCurrency() {

        Test.startTest();

        String currencyCode =
            LeadConversionController.getOrgCurrency();

        Test.stopTest();

        System.assertNotEquals(
            null,
            currencyCode,
            'Currency code should not be null'
        );

        System.assertEquals(
            UserInfo.getDefaultCurrency(),
            currencyCode,
            'Returned currency should match current user currency'
        );
    }

    @IsTest
    static void testGetLeadSummary() {

        Lead l = createLead('Summary');

        Test.startTest();

        Lead result =
            LeadConversionController.getLeadSummary(l.Id);

        Test.stopTest();

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            l.Id,
            result.Id
        );

        System.assertEquals(
            'Test Company Summary',
            result.Company
        );

        System.assertEquals(
            'leadsummary@test.com',
            result.Email
        );

        System.assertEquals(
            '9999999999',
            result.Phone
        );

        System.assertEquals(
            'Hot',
            result.Rating
        );

        System.assertEquals(
            'Web',
            result.LeadSource
        );

        System.assertEquals(
            100000,
            result.AnnualRevenue
        );
    }
    @IsTest
    static void testConvertLeadNewAccountNoOpportunity() {

        Lead l = createLead('NewAccount');

        Test.startTest();

        Id accountId =
            LeadConversionController.convertLead(
                l.Id,
                'new',
                'new',
                null,
                null,
                false,
                null
            );

        Test.stopTest();

        System.assertNotEquals(
            null,
            accountId,
            'Account should be created during conversion'
        );


        Lead convertedLead = [
            SELECT
                IsConverted,
                ConvertedAccountId,
                ConvertedContactId,
                ConvertedOpportunityId
            FROM Lead
            WHERE Id = :l.Id
        ];

        System.assertEquals(
            true,
            convertedLead.IsConverted,
            'Lead should be converted'
        );

        System.assertEquals(
            accountId,
            convertedLead.ConvertedAccountId
        );

        System.assertNotEquals(
            null,
            convertedLead.ConvertedContactId,
            'Contact should be created automatically'
        );

        System.assertEquals(
            null,
            convertedLead.ConvertedOpportunityId,
            'Opportunity should not be created'
        );
    }

    @IsTest
    static void testConvertLeadWithOpportunity() {

        Lead l = createLead('Opportunity');

        Test.startTest();

        Id accountId =
            LeadConversionController.convertLead(
                l.Id,
                'new',
                'new',
                null,
                null,
                true,
                'Test Opportunity'
            );

        Test.stopTest();

        Lead convertedLead = [
            SELECT
                IsConverted,
                ConvertedAccountId,
                ConvertedContactId,
                ConvertedOpportunityId
            FROM Lead
            WHERE Id = :l.Id
        ];

        System.assertEquals(
            true,
            convertedLead.IsConverted
        );

        System.assertEquals(
            accountId,
            convertedLead.ConvertedAccountId
        );

        System.assertNotEquals(
            null,
            convertedLead.ConvertedOpportunityId,
            'Opportunity should be created'
        );


        Opportunity opp = [
            SELECT Id, Name
            FROM Opportunity
            WHERE Id = :convertedLead.ConvertedOpportunityId
        ];

        System.assertEquals(
            'Test Opportunity',
            opp.Name
        );
    }

    @IsTest
    static void testConvertLeadExistingAccount() {

        Account existingAccount = new Account(
            Name = 'Existing Account'
        );

        insert existingAccount;


        Lead l = createLead('ExistingAccount');


        Test.startTest();

        Id accountId =
            LeadConversionController.convertLead(
                l.Id,
                'existing',
                'new',
                existingAccount.Id,
                null,
                false,
                null
            );

        Test.stopTest();


        System.assertEquals(
            existingAccount.Id,
            accountId,
            'Existing account should be used'
        );


        Lead convertedLead = [
            SELECT
                IsConverted,
                ConvertedAccountId,
                ConvertedContactId
            FROM Lead
            WHERE Id = :l.Id
        ];


        System.assertEquals(
            true,
            convertedLead.IsConverted
        );

        System.assertEquals(
            existingAccount.Id,
            convertedLead.ConvertedAccountId
        );

        System.assertNotEquals(
            null,
            convertedLead.ConvertedContactId
        );
    }

    @IsTest
    static void testConvertLeadExistingAccountAndContact() {

        Account existingAccount = new Account(
            Name = 'Existing Customer Account'
        );

        insert existingAccount;


        Contact existingContact = new Contact(
            FirstName = 'Existing',
            LastName = 'Customer',
            Email = 'existing@test.com',
            AccountId = existingAccount.Id
        );

        insert existingContact;


        Lead l = createLead('ExistingContact');


        Test.startTest();

        Id accountId =
            LeadConversionController.convertLead(
                l.Id,
                'existing',
                'existing',
                existingAccount.Id,
                existingContact.Id,
                false,
                null
            );

        Test.stopTest();


        Lead convertedLead = [
            SELECT
                IsConverted,
                ConvertedAccountId,
                ConvertedContactId
            FROM Lead
            WHERE Id = :l.Id
        ];


        System.assertEquals(
            true,
            convertedLead.IsConverted
        );

        System.assertEquals(
            existingAccount.Id,
            accountId
        );

        System.assertEquals(
            existingAccount.Id,
            convertedLead.ConvertedAccountId
        );

        System.assertEquals(
            existingContact.Id,
            convertedLead.ConvertedContactId,
            'Existing Contact should be used'
        );
    }

    @IsTest
    static void testConvertLeadOpportunityBlankName() {

        Lead l = createLead('BlankOppName');

        Test.startTest();

        Id accountId =
            LeadConversionController.convertLead(
                l.Id,
                'new',
                'new',
                null,
                null,
                true,
                ''
            );

        Test.stopTest();


        Lead convertedLead = [
            SELECT
                IsConverted,
                ConvertedAccountId,
                ConvertedOpportunityId
            FROM Lead
            WHERE Id = :l.Id
        ];


        System.assertEquals(
            true,
            convertedLead.IsConverted
        );

        System.assertEquals(
            accountId,
            convertedLead.ConvertedAccountId
        );

        System.assertNotEquals(
            null,
            convertedLead.ConvertedOpportunityId,
            'Salesforce should still create an Opportunity'
        );
    }

    @IsTest
    static void testGetContactsByAccount() {

        Account acc = new Account(
            Name = 'Contact Test Account'
        );

        insert acc;


        Contact c1 = new Contact(
            FirstName = 'Alpha',
            LastName = 'Contact',
            Email = 'alpha@test.com',
            AccountId = acc.Id
        );


        Contact c2 = new Contact(
            FirstName = 'Beta',
            LastName = 'Contact',
            Email = 'beta@test.com',
            AccountId = acc.Id
        );


        insert new List<Contact>{
            c1,
            c2
        };


        Test.startTest();

        List<Contact> contacts =
            LeadConversionController.getContactsByAccount(acc.Id);

        Test.stopTest();


        System.assertEquals(
            2,
            contacts.size(),
            'Both contacts should be returned'
        );


        Set<Id> returnedIds = new Set<Id>();

        for (Contact c : contacts) {
            returnedIds.add(c.Id);
        }


        System.assertEquals(
            true,
            returnedIds.contains(c1.Id)
        );

        System.assertEquals(
            true,
            returnedIds.contains(c2.Id)
        );

        System.assertEquals(
            c1.Id,
            contacts[0].Id,
            'Contacts should be sorted by name (Alpha before Beta)'
        );
    }

    @IsTest
    static void testConvertLeadFailureReturnsReadableMessage() {

        Lead l = createLead('AlreadyConverted');
        LeadConversionController.convertLead(l.Id, 'new', 'new', null, null, false, null);

        Test.startTest();

        String errorMessage;
        try {
            LeadConversionController.convertLead(l.Id, 'new', 'new', null, null, false, null);
        } catch (AuraHandledException e) {
            errorMessage = e.getMessage();
        }

        Test.stopTest();

        System.assertNotEquals(
            null,
            errorMessage,
            'Converting an already converted lead should throw AuraHandledException'
        );
        System.assertNotEquals(
            'Script-thrown exception',
            errorMessage,
            'The real Salesforce error message should be returned'
        );
        System.assertEquals(
            1,
            [SELECT COUNT() FROM Account WHERE Name = 'Test Company AlreadyConverted'],
            'The failed second conversion should not create another Account'
        );
    }

    @IsTest
    static void testGetContactsByAccountNull() {

        Test.startTest();

        List<Contact> contacts =
            LeadConversionController.getContactsByAccount(null);

        Test.stopTest();


        System.assertNotEquals(
            null,
            contacts
        );

        System.assertEquals(
            0,
            contacts.size(),
            'Null Account Id should return an empty list'
        );
    }
}