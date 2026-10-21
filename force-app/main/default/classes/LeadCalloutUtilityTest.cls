@IsTest
private class LeadCalloutUtilityTest {

    private class SuccessMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {

            System.assertEquals(
                'POST',
                req.getMethod(),
                'Request method should be POST.'
            );

            System.assertEquals(
                'https://zeroclick-llm-780011615101.europe-west4.run.app/score-batch',
                req.getEndpoint(),
                'Endpoint should match.'
            );

            System.assertEquals(
                'application/json',
                req.getHeader('Content-Type')
            );

            System.assertNotEquals(
                null,
                req.getBody(),
                'Request body should not be null.'
            );

            HttpResponse res = new HttpResponse();
            res.setStatusCode(200);
            res.setStatus('OK');

            res.setBody(
                JSON.serialize(
                    new Map<String, Object>{
                        'score' => 85,
                        'tier' => 'Hot',
                        'reason' => 'High intent lead',
                        'conversion_strategy' => 'Contact immediately',
                        'next_steps' => new List<String>{
                            'Call the lead',
                            'Schedule a demo',
                            'Send proposal'
                        }
                    }
                )
            );

            return res;
        }
    }


    private class EmptyNextStepsMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {

            HttpResponse res = new HttpResponse();
            res.setStatusCode(200);
            res.setStatus('OK');

            res.setBody(
                JSON.serialize(
                    new Map<String, Object>{
                        'score' => 60,
                        'tier' => 'Warm',
                        'reason' => 'Moderate lead engagement',
                        'conversion_strategy' => 'Nurture lead',
                        'next_steps' => new List<String>()
                    }
                )
            );

            return res;
        }
    }


    private class ErrorMock implements HttpCalloutMock {
        public HTTPResponse respond(HTTPRequest req) {

            HttpResponse res = new HttpResponse();
            res.setStatusCode(500);
            res.setStatus('Internal Server Error');
            res.setBody('Server Error');

            return res;
        }
    }


    @TestSetup
    static void setupData() {

        Lead ld = new Lead(
            FirstName = 'Test',
            LastName = 'Lead',
            Company = 'Test Company',
            Email = 'testlead@example.com',
            Phone = '9999999999',
            AnnualRevenue = 500000,
            NumberOfEmployees = 100
        );

        insert ld;
    }


    @IsTest
    static void testSendLeadToAPISuccess() {

        Lead ld = [
            SELECT Id
            FROM Lead
            LIMIT 1
        ];

        Test.setMock(
            HttpCalloutMock.class,
            new SuccessMock()
        );

        Test.startTest();

        LeadCalloutUtility.sendLeadToAPI(ld.Id);

        Test.stopTest();

        Lead updatedLead = [
            SELECT Id,
                   LeadScore__c,
                   Lead_Category__c,
                   Description,
                   Conversion_Strategy__c,
                   Next__c
            FROM Lead
            WHERE Id = :ld.Id
        ];

        System.assertEquals(
            85,
            updatedLead.LeadScore__c,
            'Lead score should be updated from API response.'
        );

        System.assertEquals(
            'Hot',
            updatedLead.Lead_Category__c,
            'Lead category should be updated.'
        );

        System.assertEquals(
            'High intent lead',
            updatedLead.Description,
            'Description should contain API reason.'
        );

        System.assertEquals(
            'Contact immediately',
            updatedLead.Conversion_Strategy__c,
            'Conversion strategy should be updated.'
        );

        System.assertEquals(
            'Call the lead\nSchedule a demo\nSend proposal',
            updatedLead.Next__c,
            'Next steps should be joined using new lines.'
        );
    }


    @IsTest
    static void testSuccessWithEmptyNextSteps() {

        Lead ld = [
            SELECT Id
            FROM Lead
            LIMIT 1
        ];

        Test.setMock(
            HttpCalloutMock.class,
            new EmptyNextStepsMock()
        );

        Test.startTest();

        LeadCalloutUtility.sendLeadToAPI(ld.Id);

        Test.stopTest();

        Lead updatedLead = [
            SELECT Id,
                   LeadScore__c,
                   Lead_Category__c,
                   Description,
                   Conversion_Strategy__c,
                   Next__c
            FROM Lead
            WHERE Id = :ld.Id
        ];

        System.assertEquals(
            60,
            updatedLead.LeadScore__c
        );

        System.assertEquals(
            'Warm',
            updatedLead.Lead_Category__c
        );

        System.assertEquals(
            null,
            updatedLead.Next__c,
            'Next__c should be null when API returns an empty next_steps list.'
        );
    }


    @IsTest
    static void testNon200Response() {

        Lead ld = [
            SELECT Id,
                   LeadScore__c,
                   Lead_Category__c
            FROM Lead
            LIMIT 1
        ];

        Decimal originalScore = ld.LeadScore__c;
        String originalCategory = ld.Lead_Category__c;

        Test.setMock(
            HttpCalloutMock.class,
            new ErrorMock()
        );

        Test.startTest();

        LeadCalloutUtility.sendLeadToAPI(ld.Id);

        Test.stopTest();

        Lead afterCallout = [
            SELECT Id,
                   LeadScore__c,
                   Lead_Category__c
            FROM Lead
            WHERE Id = :ld.Id
        ];

        System.assertEquals(
            originalScore,
            afterCallout.LeadScore__c,
            'Lead score should not change for non-200 response.'
        );

        System.assertEquals(
            originalCategory,
            afterCallout.Lead_Category__c,
            'Lead category should not change for non-200 response.'
        );
    }


    @IsTest
    static void testNullLeadId() {

        Test.startTest();

        LeadCalloutUtility.sendLeadToAPI(null);

        Test.stopTest();

        System.assert(
            true,
            'Method should return safely when Lead Id is null.'
        );
    }
}