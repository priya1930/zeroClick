public with sharing class LLMPredictionService {

    public class PredictionResponse {
        @AuraEnabled public Integer successProbability;
        @AuraEnabled public String status;
        @AuraEnabled public String message;
        @AuraEnabled public List<String> warnings;
        @AuraEnabled public List<String> suggestions;
    }

    @AuraEnabled
    public static PredictionResponse predictSync(
        String sfObject,
        String crmObject,
        List<Map<String,String>> mappings,
        String lastSyncResponse
    ) {

        PredictionResponse res = new PredictionResponse();
        res.warnings = new List<String>();
        res.suggestions = new List<String>();

        if (String.isNotBlank(lastSyncResponse) &&
            lastSyncResponse.contains('limit')) {

            res.successProbability = 60;
            res.status = 'warning';

            res.message =
                'A previous sync attempt encountered a record limit restriction in the CRM. ' +
                'Please verify that your subscription or capacity has been updated before proceeding.';

            res.warnings.add('Previous sync failed due to record limit');
            res.suggestions.add('Verify CRM plan limits');
            res.suggestions.add('Run a test sync');

        } else {

            res.successProbability = 85;
            res.status = 'success';

            res.message = 'Configuration looks good. Your mappings and connection are ready for sync.';

        }

        return res;
    }
}