@IsTest
private class OpportunityTriggerTest {

    @TestSetup
    static void setupData() {

        Account acc = new Account(
            Name = 'Test Opportunity Account'
        );

        insert acc;
    }


    @IsTest
    static void testOpportunityInsert() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Opportunity opp = new Opportunity(
            Name = 'Test Opportunity Insert',
            StageName = 'Prospecting',
            CloseDate = Date.today().addDays(30),
            AccountId = acc.Id,
            Amount = 50000
        );

        Test.startTest();

        insert opp;

        Test.stopTest();

        Opportunity insertedOpp = [
            SELECT Id,
                   Name,
                   StageName,
                   CloseDate,
                   AccountId,
                   Amount
            FROM Opportunity
            WHERE Id = :opp.Id
        ];

        System.assertNotEquals(
            null,
            insertedOpp.Id,
            'Opportunity should be inserted successfully.'
        );

        System.assertEquals(
            'Test Opportunity Insert',
            insertedOpp.Name
        );

        System.assertEquals(
            'Prospecting',
            insertedOpp.StageName
        );

        System.assertEquals(
            50000,
            insertedOpp.Amount
        );
    }


    @IsTest
    static void testOpportunityUpdate() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Opportunity opp = new Opportunity(
            Name = 'Opportunity Before Update',
            StageName = 'Prospecting',
            CloseDate = Date.today().addDays(30),
            AccountId = acc.Id,
            Amount = 25000
        );

        insert opp;

        Test.startTest();

        opp.Name = 'Opportunity After Update';
        opp.StageName = 'Qualification';
        opp.Amount = 75000;

        update opp;

        Test.stopTest();

        Opportunity updatedOpp = [
            SELECT Id,
                   Name,
                   StageName,
                   Amount
            FROM Opportunity
            WHERE Id = :opp.Id
        ];

        System.assertEquals(
            'Opportunity After Update',
            updatedOpp.Name,
            'Opportunity name should be updated.'
        );

        System.assertEquals(
            'Qualification',
            updatedOpp.StageName,
            'Stage should be updated.'
        );

        System.assertEquals(
            75000,
            updatedOpp.Amount,
            'Amount should be updated.'
        );
    }


    @IsTest
    static void testOpportunityDelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Opportunity opp = new Opportunity(
            Name = 'Opportunity Delete',
            StageName = 'Prospecting',
            CloseDate = Date.today().addDays(30),
            AccountId = acc.Id
        );

        insert opp;

        Id opportunityId = opp.Id;

        Test.startTest();

        delete opp;

        Test.stopTest();

        List<Opportunity> deletedOpps = [
            SELECT Id,
                   IsDeleted
            FROM Opportunity
            WHERE Id = :opportunityId
            ALL ROWS
        ];

        System.assertEquals(
            1,
            deletedOpps.size(),
            'Deleted Opportunity should exist in recycle bin.'
        );

        System.assertEquals(
            true,
            deletedOpps[0].IsDeleted,
            'Opportunity should be marked as deleted.'
        );
    }


    @IsTest
    static void testOpportunityUndelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Opportunity opp = new Opportunity(
            Name = 'Opportunity Undelete',
            StageName = 'Prospecting',
            CloseDate = Date.today().addDays(30),
            AccountId = acc.Id
        );

        insert opp;

        Id opportunityId = opp.Id;

        delete opp;

        Opportunity deletedOpp = [
            SELECT Id
            FROM Opportunity
            WHERE Id = :opportunityId
            ALL ROWS
        ];

        Test.startTest();

        undelete deletedOpp;

        Test.stopTest();

        Opportunity restoredOpp = [
            SELECT Id,
                   Name,
                   IsDeleted
            FROM Opportunity
            WHERE Id = :opportunityId
        ];

        System.assertEquals(
            false,
            restoredOpp.IsDeleted,
            'Opportunity should be restored successfully.'
        );

        System.assertEquals(
            'Opportunity Undelete',
            restoredOpp.Name,
            'Restored Opportunity should retain its original data.'
        );
    }


    @IsTest
    static void testBulkInsertAndUpdate() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        List<Opportunity> opportunities =
            new List<Opportunity>();

        for (Integer i = 0; i < 10; i++) {

            opportunities.add(
                new Opportunity(
                    Name = 'Bulk Opportunity ' + i,
                    StageName = 'Prospecting',
                    CloseDate = Date.today().addDays(30),
                    AccountId = acc.Id,
                    Amount = 10000 + i
                )
            );
        }

        Test.startTest();

        insert opportunities;

        for (Opportunity opp : opportunities) {
            opp.StageName = 'Qualification';
            opp.Amount = 50000;
        }

        update opportunities;

        Test.stopTest();

        Set<Id> opportunityIds =
            new Map<Id, Opportunity>(opportunities).keySet();

        List<Opportunity> updatedOpps = [
            SELECT Id,
                   StageName,
                   Amount
            FROM Opportunity
            WHERE Id IN :opportunityIds
        ];

        System.assertEquals(
            10,
            updatedOpps.size(),
            'All Opportunities should be processed.'
        );

        for (Opportunity opp : updatedOpps) {

            System.assertEquals(
                'Qualification',
                opp.StageName
            );

            System.assertEquals(
                50000,
                opp.Amount
            );
        }
    }


    @IsTest
    static void testBulkDeleteAndUndelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        List<Opportunity> opportunities =
            new List<Opportunity>();

        for (Integer i = 0; i < 5; i++) {

            opportunities.add(
                new Opportunity(
                    Name = 'Delete Opportunity ' + i,
                    StageName = 'Prospecting',
                    CloseDate = Date.today().addDays(30),
                    AccountId = acc.Id
                )
            );
        }

        insert opportunities;

        Set<Id> opportunityIds =
            new Map<Id, Opportunity>(opportunities).keySet();

        Test.startTest();

        delete opportunities;

        List<Opportunity> deletedOpps = [
            SELECT Id
            FROM Opportunity
            WHERE Id IN :opportunityIds
            ALL ROWS
        ];

        System.assertEquals(
            5,
            deletedOpps.size(),
            'All Opportunities should be deleted.'
        );

        undelete deletedOpps;

        Test.stopTest();

        List<Opportunity> restoredOpps = [
            SELECT Id
            FROM Opportunity
            WHERE Id IN :opportunityIds
        ];

        System.assertEquals(
            5,
            restoredOpps.size(),
            'All Opportunities should be restored.'
        );
    }
}