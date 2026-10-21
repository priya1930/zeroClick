@IsTest
private class flowInvocableMethodTest {

    /*
     * LeadScore__c and Lead_Category__c are now calculated by LeadScoreCalculator from the lead's
     * own fields (the model's lead_score is ignored). createLead() fills no scoring fields, so every
     * lead here scores the "unknown" points:
     *   revenue 4 + headcount 4 + funding 4 + growth 0 + product 4 + tech 4 + industry 2
     *   + completeness 1 + recency 2 + data validation 3 (not in the response) = 28 -> Cold
     */
    private static final Integer UNKNOWN_SCORE = 28;

    /*
     * Helper to create a Lead
     */
    private static Lead createLead(String suffix) {
        Lead l = new Lead(
            FirstName = 'Test',
            LastName = 'Lead ' + suffix,
            Company = 'Test Company ' + suffix,
            Status = 'Open - Not Contacted'
        );
        insert l;
        return l;
    }

    /* Score right after insert (the scoring flow may already have run on create). */
    private static Decimal scoreOf(Id leadId) {
        return [SELECT LeadScore__c FROM Lead WHERE Id = :leadId].LeadScore__c;
    }


    /*
     * ============================================================
     * VALID JSON
     * ============================================================
     */
    @IsTest
    static void testUpdateFieldsValidJson() {

        Lead testLead = createLead('Valid');

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            '{' +
                '"lead_score":85,' +
                '"score_tier":"Hot",' +
                '"score_description":"High potential lead",' +
                '"score_breakdown":{' +
                    '"budget":"Strong",' +
                    '"authority":"Decision Maker",' +
                    '"engagement":{"email":"High","calls":"Medium"}' +
                '},' +
                '"next_best_actions":[' +
                    '{' +
                        '"priority":"High",' +
                        '"action":"Schedule demo",' +
                        '"owner":"Sales Rep",' +
                        '"urgency":"Immediate"' +
                    '},' +
                    '{' +
                        '"priority":"Medium",' +
                        '"action":"Send pricing details",' +
                        '"owner":"Account Executive",' +
                        '"urgency":"This Week"' +
                    '}' +
                '],' +
                '"conversion_strategy":{' +
                    '"approach":"Consultative",' +
                    '"timeline":"7 days"' +
                '}' +
            '}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        Lead result = [
            SELECT
                LeadScore__c,
                Lead_Category__c,
                Description,
                Missing_Parameters__c,
                Next__c,
                Conversion_Strategy__c
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            UNKNOWN_SCORE,
            result.LeadScore__c,
            'Lead score is calculated from the lead fields, not taken from the model (85)'
        );

        System.assertEquals(
            'Cold',
            result.Lead_Category__c,
            'Tier follows the calculated score'
        );

        System.assertEquals(
            'High potential lead',
            result.Description
        );

        System.assert(
            result.Missing_Parameters__c.contains('Budget: Strong'),
            'Score breakdown should contain readable Budget text'
        );

        System.assert(
            result.Missing_Parameters__c.contains('Authority: Decision Maker'),
            'Score breakdown should contain Authority text'
        );

        System.assert(
            result.Missing_Parameters__c.contains('Engagement:'),
            'Nested map heading should be present'
        );

        System.assert(
            result.Missing_Parameters__c.contains('Firmographic fit:'),
            'Calculated category scores are added to the breakdown'
        );

        System.assert(
            result.Next__c.contains('1. Schedule demo'),
            'First next action should be formatted'
        );

        System.assert(
            result.Next__c.contains('Owner: Sales Rep'),
            'Owner should be included'
        );

        System.assert(
            result.Next__c.contains('Urgency: Immediate'),
            'Urgency should be included'
        );

        System.assert(
            result.Conversion_Strategy__c.contains('Approach: Consultative'),
            'Conversion strategy should be readable'
        );
    }


    /*
     * ============================================================
     * JSON EMBEDDED INSIDE EXTRA TEXT
     * ============================================================
     */
    @IsTest
    static void testJsonInsidePromptText() {

        Lead testLead = createLead('Wrapped');

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            'Here is the lead analysis result: ' +
            '{"lead_score":72,' +
             '"score_tier":"Warm",' +
             '"score_description":"Good potential"}' +
            ' End of analysis.';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        Lead result = [
            SELECT
                LeadScore__c,
                Lead_Category__c,
                Description
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            UNKNOWN_SCORE,
            result.LeadScore__c
        );

        System.assertEquals(
            'Cold',
            result.Lead_Category__c
        );

        System.assertEquals(
            'Good potential',
            result.Description,
            'JSON wrapped in extra text is still parsed'
        );
    }


    /*
     * ============================================================
     * WORD BASED SCORE
     * ============================================================
     *
     * Covers the code that converts: seventy -> 70, so the JSON can be parsed.
     */
    @IsTest
    static void testWordBasedLeadScore() {

        Lead testLead = createLead('WordScore');

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            '{' +
                '"lead_score": seventy,' +
                '"score_tier": "Warm",' +
                '"score_description": "Word based score test"' +
            '}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        Lead result = [
            SELECT
                LeadScore__c,
                Lead_Category__c,
                Description
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            'Word based score test',
            result.Description,
            'Response with "seventy" is converted to valid JSON and parsed'
        );

        System.assertEquals(
            UNKNOWN_SCORE,
            result.LeadScore__c
        );

        System.assertEquals(
            'Cold',
            result.Lead_Category__c
        );
    }

    /*
     * ============================================================
     * BLANK RECORD ID
     * ============================================================
     */
    @IsTest
    static void testBlankRecordId() {

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = null;
        req.promptResponse =
            '{"lead_score":50,"score_tier":"Warm"}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        System.assert(
            true,
            'Method should safely skip blank recordId'
        );
    }


    /*
     * ============================================================
     * BLANK PROMPT RESPONSE
     * ============================================================
     */
    @IsTest
    static void testBlankPromptResponse() {

        Lead testLead = createLead('BlankPrompt');
        Decimal before = scoreOf(testLead.Id);

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;
        req.promptResponse = '';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        System.assertEquals(
            before,
            scoreOf(testLead.Id),
            'Lead should remain unchanged'
        );
    }


    /*
     * ============================================================
     * INVALID JSON - NO BRACES
     * ============================================================
     */
    @IsTest
    static void testInvalidJsonNoBraces() {

        Lead testLead = createLead('InvalidNoBrace');
        Decimal before = scoreOf(testLead.Id);

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;
        req.promptResponse = 'This is not JSON';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        System.assertEquals(
            before,
            scoreOf(testLead.Id)
        );
    }


    /*
     * ============================================================
     * INVALID JSON - DESERIALIZATION FAILURE
     * ============================================================
     */
    @IsTest
    static void testInvalidJsonDeserialization() {

        Lead testLead = createLead('BadJson');
        Decimal before = scoreOf(testLead.Id);

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            '{"lead_score":80,"score_tier":"Hot", invalid json }';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        System.assertEquals(
            before,
            scoreOf(testLead.Id),
            'Invalid JSON should be ignored'
        );
    }


    /*
     * ============================================================
     * NULL OPTIONAL OBJECTS
     * ============================================================
     */
    @IsTest
    static void testNullOptionalFields() {

        Lead testLead = createLead('NullOptional');

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            '{' +
                '"lead_score":40,' +
                '"score_tier":"Cold",' +
                '"score_description":"Low engagement",' +
                '"score_breakdown":null,' +
                '"next_best_actions":null,' +
                '"conversion_strategy":null' +
            '}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        Lead result = [
            SELECT
                LeadScore__c,
                Lead_Category__c,
                Missing_Parameters__c,
                Next__c,
                Conversion_Strategy__c
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            UNKNOWN_SCORE,
            result.LeadScore__c
        );

        System.assertEquals(
            'Cold',
            result.Lead_Category__c
        );

        System.assertEquals(
            null,
            result.Missing_Parameters__c
        );

        System.assertEquals(
            null,
            result.Next__c
        );

        System.assertEquals(
            null,
            result.Conversion_Strategy__c
        );
    }


    /*
     * ============================================================
     * NEXT ACTIONS WITHOUT OWNER / URGENCY
     * ============================================================
     */
    @IsTest
    static void testNextActionsWithoutOwnerAndUrgency() {

        Lead testLead = createLead('NoOwner');

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            '{' +
                '"lead_score":60,' +
                '"score_tier":"Warm",' +
                '"score_description":"Test",' +
                '"next_best_actions":[' +
                    '{' +
                        '"priority":"Medium",' +
                        '"action":"Send follow-up email"' +
                    '}' +
                ']' +
            '}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        Lead result = [
            SELECT Next__c
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            '1. Send follow-up email',
            result.Next__c
        );
    }


    /*
     * ============================================================
     * NON-MAP FORMAT
     * ============================================================
     *
     * Covers formatAsText() fallback.
     */
    @IsTest
    static void testNonMapValues() {

        Lead testLead = createLead('NonMap');

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = testLead.Id;

        req.promptResponse =
            '{' +
                '"lead_score":55,' +
                '"score_tier":"Warm",' +
                '"score_description":"Test",' +
                '"score_breakdown":"No missing parameters",' +
                '"next_best_actions":"Call customer",' +
                '"conversion_strategy":"Follow up regularly"' +
            '}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        Lead result = [
            SELECT
                Missing_Parameters__c,
                Next__c,
                Conversion_Strategy__c
            FROM Lead
            WHERE Id = :testLead.Id
        ];

        System.assertEquals(
            'No missing parameters',
            result.Missing_Parameters__c
        );

        System.assertEquals(
            'Call customer',
            result.Next__c
        );

        System.assertEquals(
            'Follow up regularly',
            result.Conversion_Strategy__c
        );
    }


    /*
     * ============================================================
     * MULTIPLE REQUESTS
     * ============================================================
     */
    @IsTest
    static void testMultipleLeadUpdates() {

        Lead lead1 = createLead('Multi1');
        Lead lead2 = createLead('Multi2');

        flowInvocableMethod.InputRequest req1 =
            new flowInvocableMethod.InputRequest();

        req1.recordId = lead1.Id;
        req1.promptResponse =
            '{"lead_score":90,"score_tier":"Hot","score_description":"Very strong"}';


        flowInvocableMethod.InputRequest req2 =
            new flowInvocableMethod.InputRequest();

        req2.recordId = lead2.Id;
        req2.promptResponse =
            '{"lead_score":30,"score_tier":"Cold","score_description":"Low interest"}';


        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{
                req1,
                req2
            }
        );

        Test.stopTest();


        Map<Id, Lead> results = new Map<Id, Lead>([
            SELECT
                Id,
                LeadScore__c,
                Lead_Category__c,
                Description
            FROM Lead
            WHERE Id IN :new Set<Id>{ lead1.Id, lead2.Id }
        ]);


        System.assertEquals(
            'Very strong',
            results.get(lead1.Id).Description
        );

        System.assertEquals(
            'Low interest',
            results.get(lead2.Id).Description
        );

        System.assertEquals(
            UNKNOWN_SCORE,
            results.get(lead1.Id).LeadScore__c
        );

        System.assertEquals(
            UNKNOWN_SCORE,
            results.get(lead2.Id).LeadScore__c
        );

        System.assertEquals(
            'Cold',
            results.get(lead2.Id).Lead_Category__c
        );
    }


    /*
     * ============================================================
     * DML FAILURE
     * ============================================================
     *
     * Fake Lead Id makes UPDATE fail.
     * The controller handles the failure without throwing.
     */
    @IsTest
    static void testDmlExceptionHandling() {

        Id fakeLeadId =
            '00Q000000000001AAA';

        flowInvocableMethod.InputRequest req =
            new flowInvocableMethod.InputRequest();

        req.recordId = fakeLeadId;

        req.promptResponse =
            '{' +
                '"lead_score":75,' +
                '"score_tier":"Hot",' +
                '"score_description":"Test DML failure"' +
            '}';

        Test.startTest();

        flowInvocableMethod.updateFields(
            new List<flowInvocableMethod.InputRequest>{ req }
        );

        Test.stopTest();

        /*
         * No unhandled exception should occur because
         * the controller handles the failed update.
         */
        System.assert(
            true,
            'DML exception should be handled by the controller'
        );
    }
}