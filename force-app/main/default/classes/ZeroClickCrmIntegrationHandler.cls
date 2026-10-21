/**
 * Class Name      : ZeroClickCrmIntegrationHandler
 * Author          : Yamini Sharma
 * Created Date    : Feb 6, 2026
 * Last Modified On: Mar 30, 2026
 * Description     : Handles CRM integration including fetching objects/fields 
 *                   and saving Salesforce ↔ CRM field mappings.
 */
public with sharing class ZeroClickCrmIntegrationHandler {

    // Fetch allowed objects for a given CRM type
    @AuraEnabled(cacheable=true)
    public static List<String> getAllowedObjects(String crmType) {
        
        System.debug('ZeroClickCrmIntegrationHandler::1::' + crmType );
        
        List<OAuth_Provider_Config__mdt> configs = [ SELECT Allowed_Objects__c FROM OAuth_Provider_Config__mdt WHERE MasterLabel = :crmType LIMIT 1 ];
        
        if (configs.isEmpty() || String.isBlank(configs[0].Allowed_Objects__c)) return new List<String>();
       
        List<String> objectsList = configs[0].Allowed_Objects__c.split(',');
       
        for (Integer i=0; i<objectsList.size(); i++) objectsList[i] = objectsList[i].trim();
        
        System.debug('ZeroClickCrmIntegrationHandler::2::' + objectsList );
        return objectsList;
    }

    // Get Salesforce fields for a given object
    @AuraEnabled(cacheable=true)
    public static List<String> getSalesforceFields(String objectApiName) {   System.debug('ZeroClickCrmIntegrationHandler::3::' + objectApiName);
        if (String.isBlank(objectApiName)) return new List<String>();
        Map<String,Schema.SObjectType> gd = Schema.getGlobalDescribe();
        if (!gd.containsKey(objectApiName)) return new List<String>();
        Map<String,Schema.SObjectField> fields = gd.get(objectApiName).getDescribe().fields.getMap();
        List<String> fieldLabels = new List<String>();
        for (Schema.SObjectField f : fields.values()) fieldLabels.add(f.getDescribe().getLabel());
        fieldLabels.sort();                
        System.debug('ZeroClickCrmIntegrationHandler::4::' + fieldLabels);
        return fieldLabels;
    }

    // Get CRM fields via service
    @AuraEnabled
    public static List<String> getCrmFields(String crmType, String objectName) { 
        System.debug('ZeroClickCrmIntegrationHandler::5::' + crmType + '::::::::'+ objectName);
        System.debug('ZeroClickCrmIntegrationHandler::6::' + CrmMetadataSyncService.fetchCrmFields(crmType, objectName));                                                                       
        return CrmMetadataSyncService.fetchCrmFields(crmType, objectName);
    }

    @AuraEnabled
    public static Map<String,String> getCrmFieldsWithTypes(String crmType, String objectName) {
        return CrmMetadataSyncService.fetchCrmFieldsWithTypes(crmType, objectName);
    }

    // Get Salesforce fields with their data types
    @AuraEnabled(cacheable=true)
    public static Map<String,String> getSalesforceFieldsWithTypes(String objectApiName) {
        Map<String,String> result = new Map<String,String>();
        if (String.isBlank(objectApiName)) return result;			
        Map<String,Schema.SObjectType> gd = Schema.getGlobalDescribe();
        if (!gd.containsKey(objectApiName)) return result;          
        Map<String,Schema.SObjectField> fields = gd.get(objectApiName).getDescribe().fields.getMap();
        for (Schema.SObjectField f : fields.values()) {
            Schema.DescribeFieldResult dr = f.getDescribe();
            result.put(dr.getLabel(), dr.getType().name());
        }     
        return result;
    }

    /**
     * Save Salesforce ↔ CRM field mappings
     * Prevents duplicate records by checking existing mappings first
     */
    @AuraEnabled
    public static void saveMappings( String provider, String sfObject, String crmObject, List<MappingWrapper> mappings) 
    {
        if (mappings == null || mappings.isEmpty()) return;

        // Query existing mappings for this provider + object combination
        List<Integration_Field_Mapping__c> existingMappings = [
            SELECT Id, Salesforce_Field__c, CRM_Field__c
            FROM Integration_Field_Mapping__c
            WHERE Provider__c = :provider
              AND Salesforce_Object__c = :sfObject
              AND CRM_Object__c = :crmObject
        ];

        // Build a set for fast duplicate check
        Set<String> existingSet = new Set<String>();
        for (Integration_Field_Mapping__c m : existingMappings) {
            existingSet.add(m.Salesforce_Field__c + '-' + m.CRM_Field__c);
        }

        // Prepare new records for insertion
        List<Integration_Field_Mapping__c> recordsToInsert = new List<Integration_Field_Mapping__c>();

        for (MappingWrapper m : mappings) {
            if (String.isBlank(m.sfField) || String.isBlank(m.crmField)) continue;

            String key = m.sfField + '-' + m.crmField;

            // Only insert if mapping does not already exist
            if (!existingSet.contains(key)) {
                recordsToInsert.add(new Integration_Field_Mapping__c(
                    Provider__c = provider,
                    Salesforce_Object__c = sfObject,
                    Salesforce_Field__c = m.sfField,
                    CRM_Object__c = crmObject,
                    CRM_Field__c = m.crmField
                ));
            }
        }

        if (!recordsToInsert.isEmpty()) {
            insert recordsToInsert;
        }
    }

    @AuraEnabled(cacheable=true)
    public static List<MappingWrapper> getMappings( String provider, String sfObject, String crmObject) {
        if (String.isBlank(provider) || String.isBlank(sfObject) || String.isBlank(crmObject)) {
            return new List<MappingWrapper>();
        }

        List<Integration_Field_Mapping__c> records = [
            SELECT Id, Salesforce_Field__c, CRM_Field__c
            FROM Integration_Field_Mapping__c
            WHERE Provider__c = :provider
            AND Salesforce_Object__c = :sfObject
            AND CRM_Object__c = :crmObject
        ];

        List<MappingWrapper> result = new List<MappingWrapper>();

        for (Integration_Field_Mapping__c rec : records) {
            MappingWrapper w = new MappingWrapper();
            w.sfField = rec.Salesforce_Field__c;
            w.crmField = rec.CRM_Field__c;
            result.add(w);
        }
        System.debug('ZeroClickCrmIntegrationHandler::7::'+result);
        return result;
    }

    @AuraEnabled
    public static void deleteMapping(String provider, String sfObject, String crmObject, String sfField, String crmField){
        List<Integration_Field_Mapping__c> toDelete = [
            SELECT Id
            FROM Integration_Field_Mapping__c
            WHERE Provider__c         = :provider
            AND Salesforce_Object__c  = :sfObject
            AND CRM_Object__c         = :crmObject
            AND Salesforce_Field__c   = :sfField
            AND CRM_Field__c          = :crmField
            LIMIT 1
        ];
        if (!toDelete.isEmpty()) {
            delete toDelete;
        }
    }
   
    // Wrapper for field mapping data
    public class MappingWrapper {
        @AuraEnabled public String sfField { get; set; }
        @AuraEnabled public String crmField { get; set; }
    }
}