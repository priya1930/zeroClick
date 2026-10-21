@IsTest
private class LeadCountryRegionTriggerTest {

    @TestSetup
    static void setupData() {
        // Add any prerequisite data here if
        // IntegrationSyncService requires custom metadata/settings.
    }

    @IsTest
    static void testLeadInsert() {

        Lead testLead = new Lead(
            FirstName = 'Test',
            LastName = 'Lead Insert',
            Company = 'Test Company',
            Status = 'Open - Not Contacted',
            Country = 'India'
        );

        Test.startTest();

        insert testLead;

        Test.stopTest();

        Lead insertedLead = [
            SELECT Id,
                   FirstName,
                   LastName,
                   Company,
                   Country
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertNotEquals(
            null,
            insertedLead.Id,
            'Lead should be inserted successfully.'
        );

        System.assertEquals(
            'India',
            insertedLead.Country,
            'Country should remain populated.'
        );
    }


    @IsTest
    static void testLeadUpdate() {

        Lead testLead = new Lead(
            FirstName = 'Test',
            LastName = 'Lead Update',
            Company = 'Test Company',
            Status = 'Open - Not Contacted',
            Country = 'India'
        );

        insert testLead;

        Test.startTest();

        testLead.Country = 'United States';
        testLead.Company = 'Updated Test Company';

        update testLead;

        Test.stopTest();

        Lead updatedLead = [
            SELECT Id,
                   Company,
                   Country
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            'Updated Test Company',
            updatedLead.Company,
            'Lead should be updated successfully.'
        );

        System.assertEquals(
            'United States',
            updatedLead.Country,
            'Country should be updated.'
        );
    }


    @IsTest
    static void testLeadDelete() {

        Lead testLead = new Lead(
            FirstName = 'Test',
            LastName = 'Lead Delete',
            Company = 'Test Company',
            Status = 'Open - Not Contacted',
            Country = 'India'
        );

        insert testLead;

        Id leadId = testLead.Id;

        Test.startTest();

        delete testLead;

        Test.stopTest();

        List<Lead> deletedLeads = [
            SELECT Id,
                   IsDeleted
            FROM Lead
            WHERE Id = :leadId
            ALL ROWS
        ];

        System.assertEquals(
            1,
            deletedLeads.size(),
            'Deleted Lead should exist in recycle bin.'
        );

        System.assertEquals(
            true,
            deletedLeads[0].IsDeleted,
            'Lead should be marked as deleted.'
        );
    }


    @IsTest
    static void testLeadUndelete() {

        Lead testLead = new Lead(
            FirstName = 'Test',
            LastName = 'Lead Undelete',
            Company = 'Test Company',
            Status = 'Open - Not Contacted',
            Country = 'India'
        );

        insert testLead;

        Id leadId = testLead.Id;

        delete testLead;

        Lead deletedLead = [
            SELECT Id
            FROM Lead
            WHERE Id = :leadId
            ALL ROWS
        ];

        Test.startTest();

        undelete deletedLead;

        Test.stopTest();

        Lead restoredLead = [
            SELECT Id,
                   IsDeleted,
                   LastName
            FROM Lead
            WHERE Id = :leadId
        ];

        System.assertEquals(
            false,
            restoredLead.IsDeleted,
            'Lead should be restored successfully.'
        );

        System.assertEquals(
            'Lead Undelete',
            restoredLead.LastName
        );
    }


    @IsTest
    static void testBulkInsertAndUpdate() {

        List<Lead> leads = new List<Lead>();

        for (Integer i = 0; i < 10; i++) {

            leads.add(
                new Lead(
                    FirstName = 'Test ' + i,
                    LastName = 'Bulk Lead ' + i,
                    Company = 'Bulk Company ' + i,
                    Status = 'Open - Not Contacted',
                    Country = 'India'
                )
            );
        }

        Test.startTest();

        insert leads;

        for (Lead l : leads) {
            l.Country = 'United States';
        }

        update leads;

        Test.stopTest();

        List<Lead> updatedLeads = [
            SELECT Id,
                   Country
            FROM Lead
            WHERE Id IN :leads
        ];

        System.assertEquals(
            10,
            updatedLeads.size(),
            'All bulk Leads should be processed.'
        );

        for (Lead l : updatedLeads) {
            System.assertEquals(
                'United States',
                l.Country
            );
        }
    }


    @IsTest
    static void testBulkDeleteAndUndelete() {

        List<Lead> leads = new List<Lead>();

        for (Integer i = 0; i < 5; i++) {

            leads.add(
                new Lead(
                    LastName = 'Delete Lead ' + i,
                    Company = 'Delete Company ' + i,
                    Status = 'Open - Not Contacted',
                    Country = 'India'
                )
            );
        }

        insert leads;

        Set<Id> leadIds = new Map<Id, Lead>(leads).keySet();

        Test.startTest();

        delete leads;

        List<Lead> deletedLeads = [
            SELECT Id
            FROM Lead
            WHERE Id IN :leadIds
            ALL ROWS
        ];

        undelete deletedLeads;

        Test.stopTest();

        List<Lead> restoredLeads = [
            SELECT Id
            FROM Lead
            WHERE Id IN :leadIds
        ];

        System.assertEquals(
            5,
            restoredLeads.size(),
            'All deleted Leads should be undeleted.'
        );
    }
}