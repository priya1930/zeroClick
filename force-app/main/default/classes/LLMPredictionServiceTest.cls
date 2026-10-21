@IsTest
private class LLMPredictionServiceTest {

    @IsTest
    static void testPredictSyncWithLimitWarning() {

        List<Map<String, String>> mappings =
            new List<Map<String, String>>();

        mappings.add(
            new Map<String, String>{
                'salesforceField' => 'Email',
                'crmField' => 'email'
            }
        );

        mappings.add(
            new Map<String, String>{
                'salesforceField' => 'Phone',
                'crmField' => 'phone'
            }
        );

        Test.startTest();

        LLMPredictionService.PredictionResponse response =
            LLMPredictionService.predictSync(
                'Lead',
                'Contact',
                mappings,
                'Sync failed because CRM record limit was exceeded.'
            );

        Test.stopTest();

        System.assertNotEquals(
            null,
            response,
            'Response should not be null'
        );

        System.assertEquals(
            60,
            response.successProbability,
            'Probability should be 60 when record limit issue exists'
        );

        System.assertEquals(
            'warning',
            response.status,
            'Status should be warning'
        );

        System.assert(
            response.message.contains('record limit restriction'),
            'Warning message should mention record limit restriction'
        );

        System.assertEquals(
            1,
            response.warnings.size(),
            'One warning should be returned'
        );

        System.assertEquals(
            'Previous sync failed due to record limit',
            response.warnings[0]
        );

        System.assertEquals(
            2,
            response.suggestions.size(),
            'Two suggestions should be returned'
        );

        System.assertEquals(
            'Verify CRM plan limits',
            response.suggestions[0]
        );

        System.assertEquals(
            'Run a test sync',
            response.suggestions[1]
        );
    }


    @IsTest
    static void testPredictSyncSuccess() {

        List<Map<String, String>> mappings =
            new List<Map<String, String>>();

        mappings.add(
            new Map<String, String>{
                'salesforceField' => 'FirstName',
                'crmField' => 'first_name'
            }
        );

        Test.startTest();

        LLMPredictionService.PredictionResponse response =
            LLMPredictionService.predictSync(
                'Lead',
                'Customer',
                mappings,
                'Previous sync completed successfully.'
            );

        Test.stopTest();

        System.assertNotEquals(
            null,
            response
        );

        System.assertEquals(
            85,
            response.successProbability,
            'Probability should be 85 for valid configuration'
        );

        System.assertEquals(
            'success',
            response.status
        );

        System.assertEquals(
            'Configuration looks good. Your mappings and connection are ready for sync.',
            response.message
        );

        System.assertEquals(
            0,
            response.warnings.size(),
            'There should be no warnings'
        );

        System.assertEquals(
            0,
            response.suggestions.size(),
            'There should be no suggestions'
        );
    }


    @IsTest
    static void testPredictSyncBlankLastResponse() {

        Test.startTest();

        LLMPredictionService.PredictionResponse response =
            LLMPredictionService.predictSync(
                'Lead',
                'Contact',
                new List<Map<String, String>>(),
                null
            );

        Test.stopTest();

        System.assertEquals(
            85,
            response.successProbability
        );

        System.assertEquals(
            'success',
            response.status
        );

        System.assertEquals(
            0,
            response.warnings.size()
        );

        System.assertEquals(
            0,
            response.suggestions.size()
        );
    }


    @IsTest
    static void testPredictSyncEmptyString() {

        Test.startTest();

        LLMPredictionService.PredictionResponse response =
            LLMPredictionService.predictSync(
                null,
                null,
                null,
                ''
            );

        Test.stopTest();

        System.assertNotEquals(
            null,
            response
        );

        System.assertEquals(
            85,
            response.successProbability
        );

        System.assertEquals(
            'success',
            response.status
        );
    }
}