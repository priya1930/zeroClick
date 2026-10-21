public class MetadataUtil {
   public class FieldInfoWrapper {     
        @AuraEnabled public String apiName;
        @AuraEnabled public String label;
    }
    @AuraEnabled
    public static void saveSelectedFields(String selectedFields) {
        try{        System.debug('MetadataUtil.saveSelectedFields ::7::'+selectedFields);
        String userId = UserInfo.getUserId();
        upsertCMDRecord(selectedFields, userId);
        }catch (Exception ex) {
            GenericErrorLog.logException( GlobalConstants.ClassNameMetadataUtil, GlobalConstants.MethodNameSaveSelectedFields, GlobalConstants.ErrorHigh,ex, null);   
        }
    }
    private static void upsertCMDRecord(String selectedValue, String userId) {
        try{      System.debug('MetadataUtil.upsertCMDRecord ::16::'+selectedValue);
        List<Zeroclick_Selected_Column__mdt> results = [
            SELECT DeveloperName
            FROM Zeroclick_Selected_Column__mdt
            WHERE User_ID__c = :userId
            LIMIT 1
        ];
        if (!results.isEmpty()) {
            Zeroclick_Selected_Column__mdt existingRecord = results[0];
            String recordFullName = 'Zeroclick_Selected_Column__mdt.' + existingRecord.DeveloperName;
            updateCMDRecord(recordFullName, selectedValue, userId);
        } else {
            createCMDRecord(selectedValue, userId);
        }
        }catch (Exception ex) {
            	GenericErrorLog.logException(GlobalConstants.ClassNameMetadataUtil, GlobalConstants.MethodNameUpsertCMDRecord, GlobalConstants.ErrorHigh,ex, null);   
        }
    }
    private static void createCMDRecord(String selectedValue, String userId) {
        try{
        String recordName = 'Record_' + Datetime.now().getTime();

        Metadata.CustomMetadata cmd = new Metadata.CustomMetadata();
        cmd.fullName = 'Zeroclick_Selected_Column__mdt.' + recordName;
        cmd.label = 'Generated CMD Record';

        cmd.values = new List<Metadata.CustomMetadataValue>();
        cmd.values.add(newCMDValue('Lead_selected_fields__c', selectedValue));
        cmd.values.add(newCMDValue('User_ID__c', userId));
        deployCMD(cmd);
        }catch (Exception ex) {
 				GenericErrorLog.logException(GlobalConstants.ClassNameMetadataUtil,GlobalConstants.MethodNameCreateCMDRecord, GlobalConstants.ErrorHigh, ex, null);   
        }
    }
    private static void updateCMDRecord(String recordFullName, String selectedValue, String userId) {
        try{
        Metadata.CustomMetadata cmd = new Metadata.CustomMetadata();
        cmd.fullName = recordFullName;
        cmd.label = 'Generated CMD Record';
        cmd.values = new List<Metadata.CustomMetadataValue>();
        cmd.values.add(newCMDValue('Lead_selected_fields__c', selectedValue));
        cmd.values.add(newCMDValue('User_ID__c', userId));
        deployCMD(cmd);
    }catch (Exception ex) {
        GenericErrorLog.logException(GlobalConstants.ClassNameMetadataUtil,GlobalConstants.MethodNameUpdateCMDRecord, GlobalConstants.ErrorHigh, ex, null);
        }
    }
    private static void deployCMD(Metadata.CustomMetadata cmd) {
           try {
        Metadata.DeployContainer container = new Metadata.DeployContainer();
        container.addMetadata(cmd);
            Metadata.Operations.enqueueDeployment(container, null);
            System.debug('CMD record deployed: ' + cmd.fullName);
        }catch (Exception ex) {
            GenericErrorLog.logException(GlobalConstants.ClassNameMetadataUtil, GlobalConstants.MethodNameDeployCMD, GlobalConstants.ErrorHigh, ex, null);
        }
    }
    private static Metadata.CustomMetadataValue newCMDValue(String fieldAPI, Object value) {
        Metadata.CustomMetadataValue v = new Metadata.CustomMetadataValue();
        v.field = fieldAPI;
        v.value = value;
        return v;
    }
}