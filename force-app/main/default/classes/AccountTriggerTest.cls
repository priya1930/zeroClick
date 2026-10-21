@IsTest
private class AccountTriggerTest {

    @IsTest
    static void testAccountInsert() {

        Account acc = new Account(
            Name = 'Test Account Insert'
        );

        Test.startTest();

        insert acc;

        Test.stopTest();

        Account insertedAccount = [
            SELECT Id,
                   Name
            FROM Account
            WHERE Id = :acc.Id
        ];

        System.assertNotEquals(
            null,
            insertedAccount.Id,
            'Account should be inserted successfully.'
        );

        System.assertEquals(
            'Test Account Insert',
            insertedAccount.Name,
            'Account name should match.'
        );
    }


    @IsTest
    static void testAccountUpdate() {

        Account acc = new Account(
            Name = 'Test Account Before Update'
        );

        insert acc;

        Test.startTest();

        acc.Name = 'Test Account After Update';

        update acc;

        Test.stopTest();

        Account updatedAccount = [
            SELECT Id,
                   Name
            FROM Account
            WHERE Id = :acc.Id
        ];

        System.assertEquals(
            'Test Account After Update',
            updatedAccount.Name,
            'Account name should be updated.'
        );
    }


    @IsTest
    static void testAccountDelete() {

        Account acc = new Account(
            Name = 'Test Account Delete'
        );

        insert acc;

        Id accountId = acc.Id;

        Test.startTest();

        delete acc;

        Test.stopTest();

        List<Account> deletedAccounts = [
            SELECT Id,
                   IsDeleted
            FROM Account
            WHERE Id = :accountId
            ALL ROWS
        ];

        System.assertEquals(
            1,
            deletedAccounts.size(),
            'Deleted Account should exist in recycle bin.'
        );

        System.assertEquals(
            true,
            deletedAccounts[0].IsDeleted,
            'Account should be marked as deleted.'
        );
    }


    @IsTest
    static void testAccountUndelete() {

        Account acc = new Account(
            Name = 'Test Account Undelete'
        );

        insert acc;

        Id accountId = acc.Id;

        delete acc;

        Account deletedAccount = [
            SELECT Id
            FROM Account
            WHERE Id = :accountId
            ALL ROWS
        ];

        Test.startTest();

        undelete deletedAccount;

        Test.stopTest();

        Account restoredAccount = [
            SELECT Id,
                   Name,
                   IsDeleted
            FROM Account
            WHERE Id = :accountId
        ];

        System.assertEquals(
            false,
            restoredAccount.IsDeleted,
            'Account should be restored successfully.'
        );

        System.assertEquals(
            'Test Account Undelete',
            restoredAccount.Name,
            'Restored Account should retain its original name.'
        );
    }


    @IsTest
    static void testBulkInsertAndUpdate() {

        List<Account> accounts = new List<Account>();

        for (Integer i = 0; i < 10; i++) {

            accounts.add(
                new Account(
                    Name = 'Bulk Account ' + i
                )
            );
        }

        Test.startTest();

        insert accounts;

        for (Integer i = 0; i < accounts.size(); i++) {
            accounts[i].Name =
                'Updated Bulk Account ' + i;
        }

        update accounts;

        Test.stopTest();

        Set<Id> accountIds =
            new Map<Id, Account>(accounts).keySet();

        List<Account> updatedAccounts = [
            SELECT Id,
                   Name
            FROM Account
            WHERE Id IN :accountIds
        ];

        System.assertEquals(
            10,
            updatedAccounts.size(),
            'All Accounts should be inserted and updated.'
        );

        for (Account acc : updatedAccounts) {
            System.assert(
                acc.Name.startsWith('Updated Bulk Account'),
                'Account should contain updated name.'
            );
        }
    }


    @IsTest
    static void testBulkDeleteAndUndelete() {

        List<Account> accounts = new List<Account>();

        for (Integer i = 0; i < 5; i++) {

            accounts.add(
                new Account(
                    Name = 'Delete Account ' + i
                )
            );
        }

        insert accounts;

        Set<Id> accountIds =
            new Map<Id, Account>(accounts).keySet();

        Test.startTest();

        delete accounts;

        List<Account> deletedAccounts = [
            SELECT Id
            FROM Account
            WHERE Id IN :accountIds
            ALL ROWS
        ];

        System.assertEquals(
            5,
            deletedAccounts.size(),
            'All Accounts should be deleted.'
        );

        undelete deletedAccounts;

        Test.stopTest();

        List<Account> restoredAccounts = [
            SELECT Id,
                   Name
            FROM Account
            WHERE Id IN :accountIds
        ];

        System.assertEquals(
            5,
            restoredAccounts.size(),
            'All Accounts should be restored.'
        );
    }
}