@IsTest
private class GenericDMLHelperTest {

    @IsTest
    static void testInsertSObjectList() {

        List<Account> accounts = new List<Account>{
            new Account(Name = 'Test Account 1'),
            new Account(Name = 'Test Account 2')
        };

        Test.startTest();

        GenericDMLHelper.insertsObjectList(
            accounts,
            'GenericDMLHelperTest',
            'testInsertSObjectList'
        );

        Test.stopTest();

        List<Account> insertedAccounts = [
            SELECT Id, Name
            FROM Account
            WHERE Name IN ('Test Account 1', 'Test Account 2')
        ];

        System.assertEquals(
            2,
            insertedAccounts.size(),
            'Two Accounts should be inserted.'
        );
    }


    @IsTest
    static void testInsertEmptyList() {

        List<Account> accounts = new List<Account>();

        Test.startTest();

        GenericDMLHelper.insertsObjectList(
            accounts,
            'GenericDMLHelperTest',
            'testInsertEmptyList'
        );

        Test.stopTest();

        System.assertEquals(
            0,
            accounts.size(),
            'Empty list should remain empty.'
        );
    }


    @IsTest
    static void testUpsertInsertRecords() {

        List<Contact> contacts = new List<Contact>{
            new Contact(
                LastName = 'Upsert Contact 1',
                Email = 'upsert1@test.com'
            ),
            new Contact(
                LastName = 'Upsert Contact 2',
                Email = 'upsert2@test.com'
            )
        };

        Test.startTest();

        GenericDMLHelper.upsertSobjectList(
            contacts,
            'GenericDMLHelperTest',
            'testUpsertInsertRecords'
        );

        Test.stopTest();

        List<Contact> insertedContacts = [
            SELECT Id, LastName, Email
            FROM Contact
            WHERE Email IN (
                'upsert1@test.com',
                'upsert2@test.com'
            )
        ];

        System.assertEquals(
            2,
            insertedContacts.size(),
            'Two Contacts should be inserted through upsert.'
        );
    }


    @IsTest
    static void testUpsertUpdateRecords() {

        Account acc = new Account(
            Name = 'Original Account'
        );

        insert acc;

        acc.Name = 'Updated Account';

        List<Account> accounts = new List<Account>{
            acc
        };

        Test.startTest();

        GenericDMLHelper.upsertSobjectList(
            accounts,
            'GenericDMLHelperTest',
            'testUpsertUpdateRecords'
        );

        Test.stopTest();

        Account updatedAccount = [
            SELECT Id, Name
            FROM Account
            WHERE Id = :acc.Id
        ];

        System.assertEquals(
            'Updated Account',
            updatedAccount.Name,
            'Existing Account should be updated through upsert.'
        );
    }


    @IsTest
    static void testUpsertEmptyList() {

        List<Contact> contacts = new List<Contact>();

        Test.startTest();

        GenericDMLHelper.upsertSobjectList(
            contacts,
            'GenericDMLHelperTest',
            'testUpsertEmptyList'
        );

        Test.stopTest();

        System.assertEquals(
            0,
            contacts.size(),
            'Empty list should remain empty.'
        );
    }


    @IsTest
    static void testPartialSuccessInsert() {

        List<Account> accounts = new List<Account>{
            new Account(
                Name = 'Valid Account'
            ),
            new Account()
        };

        Test.startTest();

        GenericDMLHelper.insertsObjectList(
            accounts,
            'GenericDMLHelperTest',
            'testPartialSuccessInsert'
        );

        Test.stopTest();

        Integer validCount = [
            SELECT COUNT()
            FROM Account
            WHERE Name = 'Valid Account'
        ];

        System.assertEquals(
            1,
            validCount,
            'Valid record should still be inserted because allOrNone is false.'
        );
    }
}