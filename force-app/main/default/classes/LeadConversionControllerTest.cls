/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : LeadConversionControllerTest
 * Author          : <YourName>
 * Created Date    : Aug 27, 2026
 * Last Modified By: <YourName>
 * Last Modified On: Aug 27, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Aug 27, 2026  │ <YourName>   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */

@IsTest
private class LeadConversionControllerTest {

    /*
     * Helper: create a Lead that can be converted
     */
    private static Lead createLead(String suffix) {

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

        insert l;
        return l;
    }


    /*
     * ============================================================
     * GET ORG CURRENCY
     * ============================================================
     */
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


    /*
     * ============================================================
     * GET LEAD SUMMARY
     * ============================================================
     */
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


    /*
     * ============================================================
     * CONVERT LEAD - NEW ACCOUNT + NEW CONTACT
     * NO OPPORTUNITY
     * ============================================================
     */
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


    /*
     * ============================================================
     * CONVERT LEAD - CREATE OPPORTUNITY
     * ============================================================
     */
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


    /*
     * ============================================================
     * CONVERT INTO EXISTING ACCOUNT
     * ============================================================
     */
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


    /*
     * ============================================================
     * CONVERT INTO EXISTING ACCOUNT + EXISTING CONTACT
     * ============================================================
     */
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


    /*
     * ============================================================
     * OPPORTUNITY = TRUE BUT NAME BLANK
     * ============================================================
     *
     * Covers:
     * if (String.isNotBlank(opportunityName))
     */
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


    /*
     * ============================================================
     * GET CONTACTS BY ACCOUNT
     * ============================================================
     */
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
    }


    /*
     * ============================================================
     * GET CONTACTS - NULL ACCOUNT
     * ============================================================
     */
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