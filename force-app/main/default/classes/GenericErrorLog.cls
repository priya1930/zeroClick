public class GenericErrorLog {

    private static final Integer MAX_TEXT_FIELD_LENGTH = 32000;
    private static final Integer MAX_SHORT_TEXT_LENGTH = 255;

    public static void logException(String sClass, String sMethod, String sSeverity, Exception e, String sAddlInfo) {
        try {
            Map<String, Object> m = formatException(sClass, sMethod, sSeverity, e, sAddlInfo, null);
            Generic_Log__c rec = getErrorLogDetails(m);

            if (rec != null) {
                System.debug('LOGGER INSERT ATTEMPT: ' + rec);

                Database.SaveResult sr = Database.insert(rec, false);

                if (!sr.isSuccess()) {
                    System.debug('LOGGER FAILED TO INSERT RECORD: ' + sr.getErrors()[0].getMessage());
                }
            }
        }  catch (Exception ex) {
            System.debug('LOGGER FAILED COMPLETELY: ' + ex.getMessage());
        }
    }

    private static Map<String, Object> formatException(
        String sClass,
        String sMethod,
        String sSeverity,
        Exception e,
        String sAddlInfo,
        Map<String, Object> extValues
    ) {
        Map<String, Object> m = new Map<String, Object>();
        try {
            m.put('Class Name', sClass);
            m.put('Class Method', sMethod);
            m.put('Error Message', e != null ? e.getMessage() : 'Unknown Error');
            m.put('Stack Trace', e != null ? e.getStackTraceString() : '');
            m.put('Severity', sSeverity);
            m.put('Additional Information', sAddlInfo);

            m.put('User Id', UserInfo.getUserId());
            m.put('User Name', UserInfo.getName());
            m.put('Profile Id', UserInfo.getProfileId());

            m.put('CPU Time Consumed', Limits.getCpuTime());
            m.put('DML Used', Limits.getDmlStatements());
            m.put('SOQL Used', Limits.getQueries());

            if (extValues != null) m.putAll(extValues);

        } catch (Exception ex) {
            System.debug('LOGGER FORMAT FAILED: ' + ex.getMessage());
        }
        return m;
    }

    private static Generic_Log__c getErrorLogDetails(Map<String, Object> m) {
        Generic_Log__c logRec = new Generic_Log__c();
        try {
            logRec.Class_Name__c = safeTruncate(String.valueOf(m.get('Class Name')), MAX_SHORT_TEXT_LENGTH);
            logRec.Class_Method__c = safeTruncate(String.valueOf(m.get('Class Method')), MAX_SHORT_TEXT_LENGTH);
            logRec.Error_Message__c = safeTruncate(String.valueOf(m.get('Error Message')), MAX_TEXT_FIELD_LENGTH);
            logRec.Stack_Trace__c = safeTruncate(String.valueOf(m.get('Stack Trace')), MAX_TEXT_FIELD_LENGTH);
            logRec.Severity__c = safeTruncate(String.valueOf(m.get('Severity')), MAX_SHORT_TEXT_LENGTH);
            logRec.Additional_Information__c = safeTruncate(String.valueOf(m.get('Additional Information')), MAX_TEXT_FIELD_LENGTH);

            logRec.User_Id__c = safeTruncate(String.valueOf(m.get('User Id')), MAX_SHORT_TEXT_LENGTH);
            logRec.User_Name__c = safeTruncate(String.valueOf(m.get('User Name')), MAX_SHORT_TEXT_LENGTH);
            logRec.Profile_Id__c = safeTruncate(String.valueOf(m.get('Profile Id')), MAX_SHORT_TEXT_LENGTH);

            logRec.CPU_Time_Used__c = m.containsKey('CPU Time Consumed') && m.get('CPU Time Consumed') != null
                ? String.valueOf(m.get('CPU Time Consumed')) : null;
            logRec.DML_Used__c = m.containsKey('DML Used') && m.get('DML Used') != null
                ? String.valueOf(m.get('DML Used')) : null;
            logRec.SOQL_Used__c = m.containsKey('SOQL Used') && m.get('SOQL Used') != null
                ? String.valueOf(m.get('SOQL Used')) : null;

        } catch (Exception ex) {
            System.debug('LOGGER FIELD ASSIGNMENT FAILED: ' + ex.getMessage());
        }
        return logRec;
    }

    private static String safeTruncate(String value, Integer maxLength) {
        if (value == null) return null;
        return value.length() > maxLength ? value.substring(0, maxLength) : value;
    }
}