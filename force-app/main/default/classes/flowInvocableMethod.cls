public class flowInvocableMethod {

    public class InputRequest {
        @InvocableVariable(label = 'recordId' description = 'recordId' required = true)
        public String recordId;

        @InvocableVariable(label = 'promptResponse' description = 'promptResponse')
        public String promptResponse;
    }

    private static final List<String> CATEGORIES = new List<String>{ 'firmographic_fit', 'product_intent_fit', 'contact_quality' };
    private static final Map<String, Integer> CATEGORY_MAX = new Map<String, Integer>{
        'firmographic_fit' => 40, 'product_intent_fit' => 35, 'contact_quality' => 25
    };

    @InvocableMethod(label = 'Inputs Response' description = 'It takes response from flow and updating the respective fields')
    public static void updateFields(List<InputRequest> inputReq) {

        // Load the lead fields the score is calculated from (one query for the whole list).
        Set<Id> ids = new Set<Id>();
        for (InputRequest var : inputReq) {
            if (String.isNotBlank(var.recordId)) {
                try {
                    ids.add(Id.valueOf(var.recordId));
                } catch (Exception e) {
                    System.debug('Invalid recordId, the update will fail and be logged: ' + var.recordId);
                }
            }
        }
        Map<Id, Lead> leads = new Map<Id, Lead>((List<Lead>) Database.query(
            'SELECT Id, ' + String.join(LeadScoreCalculator.FIELDS, ', ') + ' FROM Lead WHERE Id IN :ids'));

        List<Lead> leadsToUpdate = new List<Lead>();

        for (InputRequest var : inputReq) {

            if (String.isBlank(var.recordId) || String.isBlank(var.promptResponse)) {
                System.debug('Either recordId or promptResponse is blank.');
                continue;
            }

            String input = var.promptResponse;
            Integer startIdx = input.indexOf('{');
            Integer endIdx   = input.lastIndexOf('}');

            if (startIdx == -1 || endIdx == -1 || endIdx < startIdx) {
                System.debug('Invalid JSON found.' + input);
                continue;
            }

            String jsonString = input.substring(startIdx, endIdx + 1);

            // Fix unquoted word-based lead_score values e.g. seventy → 70
            Map<String, Integer> wordMap = new Map<String, Integer>{
                'zero' => 0, 'one' => 1, 'two' => 2, 'three' => 3, 'four' => 4, 'five' => 5, 'six' => 6,
                'seven' => 7, 'eight' => 8, 'nine' => 9, 'ten' => 10, 'eleven' => 11, 'twelve' => 12,
                'thirteen' => 13, 'fourteen' => 14, 'fifteen' => 15, 'sixteen' => 16, 'seventeen' => 17,
                'eighteen' => 18, 'nineteen' => 19, 'twenty' => 20, 'thirty' => 30, 'forty' => 40,
                'fifty' => 50, 'sixty' => 60, 'seventy' => 70, 'eighty' => 80, 'ninety' => 90, 'hundred' => 100
            };
            for (String word : wordMap.keySet()) {
                jsonString = jsonString.replaceAll(
                    '"lead_score"\\s*:\\s*' + word + '\\b',
                    '"lead_score": ' + String.valueOf(wordMap.get(word))
                );
            }

            System.debug('JSON AFTER SCORE FIX => ' + jsonString);

            Map<String, Object> parsed;
            try {
                parsed = (Map<String, Object>) JSON.deserializeUntyped(jsonString);
            } catch (Exception e) {
                System.debug('DESERIALIZE ERROR: ' + e.getMessage());
                continue;
            }

            Lead objLead = new Lead(Id = var.recordId);
            Lead current = leads.get(objLead.Id);

            Boolean isScoreResponse = parsed.containsKey('lead_score');
            if (!isScoreResponse) {
                // Not a scoring response: leave the lead's score as it is (same as before).
                if (parsed.get('score_tier') != null) {
                    objLead.Lead_Category__c = (String) parsed.get('score_tier');
                }
            } else if (current != null) {
                // Score and tier are calculated from the lead's fields with the template's rules.
                // Only data_validation (a judgement call) is taken from the model.
                Object modelScore = parsed.get('lead_score');
                LeadScoreCalculator.Result calc = LeadScoreCalculator.calculate(
                    current, modelDataValidation(parsed), Date.today());
                objLead.LeadScore__c = calc.score;
                String modelTier = (String) parsed.get('score_tier');
                Boolean disqualified = modelTier == 'Disqualified'
                    && calc.components.get('contact_quality').get('data_validation') == 0;
                objLead.Lead_Category__c = disqualified ? 'Disqualified' : calc.tier;
                applyToBreakdown(parsed, calc);
                System.debug('SCORE ' + var.recordId + ': model said ' + modelScore
                    + ', calculated ' + calc.score + ' (' + objLead.Lead_Category__c + ')');
            } else {
                // Lead not visible: fall back to the model's score, capped to 0-100.
                Object scoreObj = parsed.get('lead_score');
                if (scoreObj != null) {
                    Decimal s = Decimal.valueOf(String.valueOf(scoreObj));
                    s = s > 100 ? 100 : (s < 0 ? 0 : s);
                    objLead.LeadScore__c = s;
                    objLead.Lead_Category__c = LeadScoreCalculator.tierFor(s.intValue());
                }
            }

            objLead.Description = (String) parsed.get('score_description');

            // Convert nested objects to readable text instead of raw JSON
            objLead.Missing_Parameters__c   = formatAsText(parsed.get('score_breakdown'));
            objLead.Next__c                 = formatNextActions(parsed.get('next_best_actions'));
            objLead.Conversion_Strategy__c  = formatAsText(parsed.get('conversion_strategy'));

            leadsToUpdate.add(objLead);
        }

        if (!leadsToUpdate.isEmpty()) {
            // Save each lead independently so one failing lead does not undo the others.
            Database.SaveResult[] results = Database.update(leadsToUpdate, false);
            Integer ok = 0;
            for (Integer i = 0; i < results.size(); i++) {
                if (results[i].isSuccess()) {
                    ok++;
                } else {
                    System.debug(LoggingLevel.ERROR, 'DML ERROR on ' + leadsToUpdate[i].Id + ': '
                        + results[i].getErrors()[0].getMessage());
                }
            }
            System.debug('SUCCESS: Updated ' + ok + ' of ' + leadsToUpdate.size() + ' Lead(s).');
        }
    }

    private static Object modelDataValidation(Map<String, Object> parsed) {
        Map<String, Object> breakdown = asMap(parsed.get('score_breakdown'));
        Map<String, Object> contact = breakdown == null ? null : asMap(breakdown.get('contact_quality'));
        Map<String, Object> comps = contact == null ? null : asMap(contact.get('component_breakdown'));
        return comps == null ? null : comps.get('data_validation');
    }

    /** Replaces the model's numbers in score_breakdown with the calculated ones, so the saved text matches the score. */
    private static void applyToBreakdown(Map<String, Object> parsed, LeadScoreCalculator.Result calc) {
        parsed.put('lead_score', calc.score);
        Map<String, Object> breakdown = asMap(parsed.get('score_breakdown'));
        if (breakdown == null) {
            return; // no breakdown, or free text: keep what the model wrote
        }
        for (String cat : CATEGORIES) {
            Map<String, Object> section = asMap(breakdown.get(cat));
            if (section == null) {
                section = new Map<String, Object>();
                breakdown.put(cat, section);
            }
            section.put('score', calc.categoryScores.get(cat));
            section.put('max', CATEGORY_MAX.get(cat));
            section.put('component_breakdown', calc.components.get(cat));
        }
        breakdown.remove('engagement_signals');
    }

    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<String, Object> ? (Map<String, Object>) o : null;
    }

    // Converts a Map<String, Object> into readable "Key: Value" lines
    private static String formatAsText(Object obj) {
        if (obj == null) return null;

        if (obj instanceof Map<String, Object>) {
            Map<String, Object> m = (Map<String, Object>) obj;
            List<String> lines = new List<String>();
            for (String key : m.keySet()) {
                Object val = m.get(key);
                String readableKey = key.replace('_', ' ').capitalize();

                if (val instanceof Map<String, Object>) {
                    lines.add(readableKey + ':');
                    Map<String, Object> nested = (Map<String, Object>) val;
                    for (String nestedKey : nested.keySet()) {
                        String nKey = nestedKey.replace('_', ' ').capitalize();
                        lines.add('   ' + nKey + ': ' + String.valueOf(nested.get(nestedKey)));
                    }
                } else {
                    lines.add(readableKey + ': ' + String.valueOf(val));
                }
            }
            return String.join(lines, '\n');
        }

        return String.valueOf(obj);
    }

    // Converts a List of action objects into a numbered, readable list
    private static String formatNextActions(Object obj) {
        if (obj == null) return null;

        if (obj instanceof List<Object>) {
            List<Object> actions = (List<Object>) obj;
            List<String> lines = new List<String>();
            Integer counter = 1;

            for (Object actionObj : actions) {
                if (actionObj instanceof Map<String, Object>) {
                    Map<String, Object> action = (Map<String, Object>) actionObj;
                    String actionText = String.valueOf(action.get('action'));
                    String owner = String.valueOf(action.get('owner'));
                    String urgency = String.valueOf(action.get('urgency'));

                    String line = counter + '. ' + actionText;
                    if (owner != null && owner != 'null') line += ' (Owner: ' + owner + ')';
                    if (urgency != null && urgency != 'null') line += ' [Urgency: ' + urgency + ']';

                    lines.add(line);
                    counter++;
                }
            }
            return String.join(lines, '\n\n');
        }

        return String.valueOf(obj);
    }
}