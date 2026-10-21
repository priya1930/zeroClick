@IsTest
private class LeadDailyScoringBatchTest {

    private static final String GOOD_RESPONSE =
        'Here is the result: {"lead_score": 82, "score_tier": "Hot", "score_description": "Strong fit for Sales Cloud."}';

    // Your flow may fill Description on insert; clear it so the batch sees unscored leads.
    private static void clearDescriptions(List<Lead> leads) {
        for (Lead l : leads) {
            l.Description = null;
        }
        update leads;
    }

    private static void runBatch(LeadDailyScoringBatch batch) {
        Test.startTest();
        Database.executeBatch(batch, LeadDailyScoringBatch.BATCH_SIZE);
        Test.stopTest();
    }

    @IsTest
    static void scoresUnscoredLeadsCreatedToday() {
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 5; i++) {
            leads.add(new Lead(LastName = 'Test ' + i, Company = 'Acme ' + i, Industry = 'Technology'));
        }
        insert leads;
        clearDescriptions(leads);
        LeadDailyScoringBatch.mockResponse = GOOD_RESPONSE;

        runBatch(new LeadDailyScoringBatch());

        for (Lead l : [SELECT LeadScore__c, Lead_Category__c, Description FROM Lead WHERE Id IN :leads]) {
            // Score comes from LeadScoreCalculator (not the model's 82): Industry Technology only,
            // everything else unknown = 4+4+4+0 + 4+4+10 + 1+2+3 = 36 -> Cold.
            Assert.areEqual(36, l.LeadScore__c);
            Assert.areEqual('Cold', l.Lead_Category__c);
            Assert.areEqual('Strong fit for Sales Cloud.', l.Description);
        }
    }

    @IsTest
    static void respectsLeadLimit() {
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 5; i++) {
            leads.add(new Lead(LastName = 'Test ' + i, Company = 'Acme ' + i, Industry = 'Technology'));
        }
        insert leads;
        clearDescriptions(leads);
        LeadDailyScoringBatch.mockResponse = GOOD_RESPONSE;

        runBatch(new LeadDailyScoringBatch(Date.today(), 2));

        Assert.areEqual(2, [SELECT COUNT() FROM Lead WHERE Id IN :leads AND LeadScore__c = 36]);
    }

    @IsTest
    static void skipsAlreadyScoredLeads() {
        Lead l = new Lead(LastName = 'Test', Company = 'Acme', Industry = 'Technology');
        insert l;
        l.Description = 'already scored';
        update l;
        LeadDailyScoringBatch.mockResponse = GOOD_RESPONSE;

        runBatch(new LeadDailyScoringBatch());

        Assert.areEqual('already scored', [SELECT Description FROM Lead WHERE Id = :l.Id].Description);
    }

    @IsTest
    static void skipsLeadsWithNoScoringData() {
        Lead l = new Lead(LastName = 'Test', Company = 'Acme');
        insert l;
        clearDescriptions(new List<Lead>{ l });
        LeadDailyScoringBatch.mockResponse = GOOD_RESPONSE;

        runBatch(new LeadDailyScoringBatch());

        Assert.isNull([SELECT Description FROM Lead WHERE Id = :l.Id].Description);
    }

    @IsTest
    static void ignoresLeadsFromOtherDays() {
        Lead l = new Lead(LastName = 'Old', Company = 'Acme', Industry = 'Technology');
        insert l;
        clearDescriptions(new List<Lead>{ l });
        Test.setCreatedDate(l.Id, Datetime.now().addDays(-2));
        LeadDailyScoringBatch.mockResponse = GOOD_RESPONSE;

        runBatch(new LeadDailyScoringBatch());

        Assert.isNull([SELECT Description FROM Lead WHERE Id = :l.Id].Description);
    }

    @IsTest
    static void unparseableResponseLeavesLeadUnscored() {
        Lead l = new Lead(LastName = 'Test', Company = 'Acme', Industry = 'Technology');
        insert l;
        clearDescriptions(new List<Lead>{ l });
        LeadDailyScoringBatch.mockResponse = 'Sorry, I cannot score this lead.';

        runBatch(new LeadDailyScoringBatch());

        Assert.isNull([SELECT Description FROM Lead WHERE Id = :l.Id].Description);
    }

    @IsTest
    static void emptyResponseLeavesLeadUnchanged() {
        Lead l = new Lead(LastName = 'Test', Company = 'Acme', Industry = 'Technology');
        insert l;
        clearDescriptions(new List<Lead>{ l });
        LeadDailyScoringBatch.mockResponse = null;

        runBatch(new LeadDailyScoringBatch());

        Assert.isNull([SELECT Description FROM Lead WHERE Id = :l.Id].Description);
    }

    @IsTest
    static void slicesIntoEqualRanges() {
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 7; i++) {
            leads.add(new Lead(LastName = 'Slice ' + i, Company = 'Acme ' + i));
        }
        insert leads;
        List<Id> ids = new List<Id>();
        for (Lead l : [SELECT Id FROM Lead WHERE Id IN :leads ORDER BY Id]) {
            ids.add(l.Id);
        }

        List<List<Id>> ranges = LeadDailyScoringBatch.sliceBoundaries(ids, 3);

        Assert.areEqual(3, ranges.size());
        Assert.areEqual(ids[0], ranges[0][0], 'First range starts at the first Id');
        Assert.areEqual(ids[6], ranges[2][1], 'Last range ends at the last Id');
        Assert.areEqual(0, LeadDailyScoringBatch.sliceBoundaries(new List<Id>(), 5).size());
        Assert.areEqual(2, LeadDailyScoringBatch.sliceBoundaries(new List<Id>{ ids[0], ids[1] }, 5).size(),
            'Never more ranges than leads');
    }

    @IsTest
    static void runInParallelScoresEachSlice() {
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 4; i++) {
            leads.add(new Lead(LastName = 'Par ' + i, Company = 'Acme ' + i, Industry = 'Technology'));
        }
        insert leads;
        clearDescriptions(leads);
        LeadDailyScoringBatch.mockResponse = GOOD_RESPONSE;

        Test.startTest();
        List<Id> jobIds = LeadDailyScoringBatch.runInParallel(Date.today(), 1); // tests allow one batch job
        Test.stopTest();

        Assert.areEqual(1, jobIds.size());
        Assert.areEqual(4, [SELECT COUNT() FROM Lead WHERE Id IN :leads AND LeadScore__c = 36]);
    }

    @IsTest
    static void schedulesDailyJob() {
        Test.startTest();
        Id jobId = System.schedule('Daily Lead Scoring TEST', '0 0 23 * * ?', new LeadDailyScoringBatch());
        Test.stopTest();

        Assert.areEqual('0 0 23 * * ?', [SELECT CronExpression FROM CronTrigger WHERE Id = :jobId].CronExpression);
    }
}