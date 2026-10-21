@IsTest
private class LeadScoreParserTest {

    private static flowInvocableMethod.InputRequest req(Id leadId, String response) {
        flowInvocableMethod.InputRequest r = new flowInvocableMethod.InputRequest();
        r.recordId = leadId;
        r.promptResponse = response;
        return r;
    }

    // Scoring fields pre-filled so the save does not trigger re-scoring through the flow.
    private static Lead newLead() {
        Lead l = new Lead(LastName = 'Doe', Company = 'Acme', Industry = 'Other', AnnualRevenue = 1,
            NumberOfEmployees = 1, Funding_Amount__c = 1, Technology__c = 'Robotics', Phone = '1');
        insert l;
        return l;
    }

    @IsTest
    static void ignoresInflatedModelScore() {
        Lead l = newLead();
        String response = 'Result: {"lead_score": 110, "score_tier": "Hot", "score_description": "Great fit.",'
            + '"score_breakdown": {"contact_quality": {"score": 25, "component_breakdown": {"data_validation": 5}},'
            + '"engagement_signals": {"score": 18, "max": 10}},'
            + '"next_best_actions": [{"priority": 1, "action": "Call", "owner": "SDR", "urgency": "High"}]}';

        Test.startTest();
        flowInvocableMethod.updateFields(new List<flowInvocableMethod.InputRequest>{ req(l.Id, response) });
        Test.stopTest();

        Lead after = [SELECT LeadScore__c, Lead_Category__c, Description, Missing_Parameters__c, Next__c FROM Lead WHERE Id = :l.Id];
        Assert.isTrue(after.LeadScore__c <= 100, 'Score never exceeds 100');
        // revenue 4 + headcount 2 + funding 4 + growth 0 + product 4 + tech 7 + industry 4
        // + completeness 4 + recency 2 + validation 5 = 36
        Assert.areEqual(36, after.LeadScore__c);
        Assert.areEqual('Cold', after.Lead_Category__c, 'Tier follows the calculated score, not the model');
        Assert.areEqual('Great fit.', after.Description);
        Assert.isFalse(after.Missing_Parameters__c.contains('Engagement'), 'Invented bonus section is removed');
        Assert.isTrue(after.Next__c.startsWith('1. Call'));
    }

    @IsTest
    static void skipsInvalidResponses() {
        Lead l = newLead();
        Decimal before = [SELECT LeadScore__c FROM Lead WHERE Id = :l.Id].LeadScore__c;
        Test.startTest();
        flowInvocableMethod.updateFields(new List<flowInvocableMethod.InputRequest>{
            req(l.Id, 'no json here'), req(l.Id, null), req(l.Id, '{"note": "not a score"}')
        });
        Test.stopTest();
        Decimal after = [SELECT LeadScore__c FROM Lead WHERE Id = :l.Id].LeadScore__c;
        Assert.areEqual(before, after, 'Invalid responses leave the score unchanged');
    }
}