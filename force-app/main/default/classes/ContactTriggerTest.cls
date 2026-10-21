@IsTest
private class ContactTriggerTest {

    @TestSetup
    static void setupData() {

        Account acc = new Account(
            Name = 'Test Account'
        );

        insert acc;
    }


    @IsTest
    static void testContactInsert() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Contact con = new Contact(
            FirstName = 'Test',
            LastName = 'Contact Insert',
            Email = 'insert@test.com',
            Phone = '9876543210',
            AccountId = acc.Id
        );

        Test.startTest();

        insert con;

        Test.stopTest();

        Contact insertedContact = [
            SELECT Id,
                   FirstName,
                   LastName,
                   Email,
                   Phone,
                   AccountId
            FROM Contact
            WHERE Id = :con.Id
        ];

        System.assertNotEquals(
            null,
            insertedContact.Id,
            'Contact should be inserted successfully.'
        );

        System.assertEquals(
            'Contact Insert',
            insertedContact.LastName,
            'Last Name should match.'
        );

        System.assertEquals(
            'insert@test.com',
            insertedContact.Email,
            'Email should match.'
        );
    }


    @IsTest
    static void testContactUpdate() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Contact con = new Contact(
            FirstName = 'Test',
            LastName = 'Contact Update',
            Email = 'beforeupdate@test.com',
            AccountId = acc.Id
        );

        insert con;

        Test.startTest();

        con.Email = 'afterupdate@test.com';
        con.Phone = '9999999999';

        update con;

        Test.stopTest();

        Contact updatedContact = [
            SELECT Id,
                   Email,
                   Phone
            FROM Contact
            WHERE Id = :con.Id
        ];

        System.assertEquals(
            'afterupdate@test.com',
            updatedContact.Email,
            'Email should be updated.'
        );

        System.assertEquals(
            '9999999999',
            updatedContact.Phone,
            'Phone should be updated.'
        );
    }


    @IsTest
    static void testContactDelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Contact con = new Contact(
            FirstName = 'Test',
            LastName = 'Contact Delete',
            Email = 'delete@test.com',
            AccountId = acc.Id
        );

        insert con;

        Id contactId = con.Id;

        Test.startTest();

        delete con;

        Test.stopTest();

        List<Contact> deletedContacts = [
            SELECT Id,
                   IsDeleted
            FROM Contact
            WHERE Id = :contactId
            ALL ROWS
        ];

        System.assertEquals(
            1,
            deletedContacts.size(),
            'Deleted Contact should exist in recycle bin.'
        );

        System.assertEquals(
            true,
            deletedContacts[0].IsDeleted,
            'Contact should be marked as deleted.'
        );
    }


    @IsTest
    static void testContactUndelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Contact con = new Contact(
            FirstName = 'Test',
            LastName = 'Contact Undelete',
            Email = 'undelete@test.com',
            AccountId = acc.Id
        );

        insert con;

        Id contactId = con.Id;

        delete con;

        Contact deletedContact = [
            SELECT Id
            FROM Contact
            WHERE Id = :contactId
            ALL ROWS
        ];

        Test.startTest();

        undelete deletedContact;

        Test.stopTest();

        Contact restoredContact = [
            SELECT Id,
                   IsDeleted,
                   LastName
            FROM Contact
            WHERE Id = :contactId
        ];

        System.assertEquals(
            false,
            restoredContact.IsDeleted,
            'Contact should be restored successfully.'
        );

        System.assertEquals(
            'Contact Undelete',
            restoredContact.LastName,
            'Restored Contact should retain its data.'
        );
    }


    @IsTest
    static void testBulkInsertAndUpdate() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        List<Contact> contacts = new List<Contact>();

        for (Integer i = 0; i < 10; i++) {

            contacts.add(
                new Contact(
                    FirstName = 'Bulk ' + i,
                    LastName = 'Contact ' + i,
                    Email = 'bulk' + i + '@test.com',
                    AccountId = acc.Id
                )
            );
        }

        Test.startTest();

        insert contacts;

        for (Integer i = 0; i < contacts.size(); i++) {
            contacts[i].Phone = '99999999' + i;
        }

        update contacts;

        Test.stopTest();

        Set<Id> contactIds = new Map<Id, Contact>(contacts).keySet();

        List<Contact> updatedContacts = [
            SELECT Id,
                   Phone
            FROM Contact
            WHERE Id IN :contactIds
        ];

        System.assertEquals(
            10,
            updatedContacts.size(),
            'All Contacts should be inserted and updated.'
        );
    }


    @IsTest
    static void testBulkDeleteAndUndelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        List<Contact> contacts = new List<Contact>();

        for (Integer i = 0; i < 5; i++) {

            contacts.add(
                new Contact(
                    FirstName = 'Delete ' + i,
                    LastName = 'Bulk Contact ' + i,
                    AccountId = acc.Id
                )
            );
        }

        insert contacts;

        Set<Id> contactIds =
            new Map<Id, Contact>(contacts).keySet();

        Test.startTest();

        delete contacts;

        List<Contact> deletedContacts = [
            SELECT Id
            FROM Contact
            WHERE Id IN :contactIds
            ALL ROWS
        ];

        undelete deletedContacts;

        Test.stopTest();

        List<Contact> restoredContacts = [
            SELECT Id
            FROM Contact
            WHERE Id IN :contactIds
        ];

        System.assertEquals(
            5,
            restoredContacts.size(),
            'All Contacts should be restored.'
        );
    }
}