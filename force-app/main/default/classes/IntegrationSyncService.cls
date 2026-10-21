public with sharing class IntegrationSyncService {
    
    public static void handleInsert(String objectName, List<SObject> records){
        syncRecords(objectName, records, 'CREATE');
        system.debug('debug IntegrationSyncService ::1:: ');
    }
    
    public static void handleUpdate(String objectName, List<SObject> records, Map<Id,SObject> oldMap){
        syncRecords(objectName, records, 'UPDATE');
    }
    
    public static void handleDelete(String objectName, List<SObject> records){
        syncRecords(objectName, records, 'DELETE');
    }
    
    public static void handleUndelete(String objectName, List<SObject> records){
        syncRecords(objectName, records, 'UNDELETE');
    }
    
    public class CRMCalloutRequest {
        public String provider;
        public String crmObject;
        public Map<String, Object> payload;
        public String operation;
        
        public CRMCalloutRequest(String provider, String crmObject, Map<String, Object> payload, String operation) {
            this.provider = provider;
            this.crmObject = crmObject;
            this.payload = payload;
            this.operation = operation;
        }
    }
    
    private static void syncRecords(String objectName, List<SObject> records, String operation){
        // Get all mappings for this object
        List<Integration_Field_Mapping__c> mappings = [SELECT Salesforce_Field__c, CRM_Field__c, CRM_Object__c, Provider__c FROM Integration_Field_Mapping__c WHERE Salesforce_Object__c = :objectName LIMIT 1 ];
        
        if(mappings.isEmpty()) return;
        
        // Get field describe for this SObject type
        Map<String, SObjectField> describeFields = Schema.getGlobalDescribe().get(objectName).getDescribe().fields.getMap();
               

        List<CRMCalloutRequest> requests = new List<CRMCalloutRequest>();
        
        for (SObject rec : records) {
            
            Map<String,Object> payload = new Map<String,Object>();
            
            for (Integration_Field_Mapping__c mapRec : mappings) {
                Object value;
                String sfFieldAPI = mapRec.Salesforce_Field__c;
                
                if (objectName == 'Contact' && sfFieldAPI == 'Full Name') {
                    
                    String firstName = (String) rec.get('FirstName');   
                    System.debug('debug IntegrationSyncService ::6::firstName' + firstName);
                    String lastName  = (String) rec.get('LastName');     
                    System.debug('debug IntegrationSyncService ::7::lastName' + lastName);
                    value = (firstName != null ? firstName : '') + ' ' + (lastName != null ? lastName : '');
                }
                else if (describeFields.containsKey(sfFieldAPI)) {
                    value = rec.get(sfFieldAPI);
                }
                else {
                    value = getValueByLabel(rec, describeFields, sfFieldAPI);
                }
                
                payload.put(mapRec.CRM_Field__c, value);
            }
            
            requests.add(new CRMCalloutRequest( mappings[0].Provider__c,mappings[0].CRM_Object__c, payload, operation));
        }
        System.enqueueJob(new CRMCalloutQueueable(requests));
    }
    
    // Helper: resolves a field by label if API name is not correct
    private static Object getValueByLabel(SObject rec, Map<String,SObjectField> describeFields, String label){
        for(String apiName : describeFields.keySet()){
            if(describeFields.get(apiName).getDescribe().getLabel() == label){
                System.debug('debug IntegrationSyncService ::9::' + rec.get(apiName));
                return rec.get(apiName);
            }
        }
        // If not found, return null
        return null;
    }
}