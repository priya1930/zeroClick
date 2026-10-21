// /**
//  * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
//  * Class Name      : leadExportBatch
//  * Author          : Hardik Sharma
//  * Created Date    : Feb 20, 2026
//  * Last Modified By: Hardik Sharma
//  * Last Modified On: Feb 20, 2026
//  * Description     : This class implements for......
//  *  
//  * Change History  :
//  *  Date          │   Author     │   Change
//  * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
//  *  Feb 10, 2026  │ Hardik Sharma   │ Initial version
//  * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
//  */


public class LeadExportBatch implements Database.Batchable<SObject>, Database.Stateful {
    
    private String fieldSetName;
    private String filtersJSON;
    private String selectedFieldsJSON;
    private String csvData = '';
    private List<String> headers = new List<String>();
    private List<String> selectedApiNames = new List<String>();

    @TestVisible
    private static String testSelectedFieldsJSON;
    
    public LeadExportBatch(String fieldSetName, String filtersJSON, String selectedFieldsJSON) {
        this.fieldSetName = fieldSetName;
        this.filtersJSON = filtersJSON;
        this.selectedFieldsJSON = selectedFieldsJSON;
        
        System.debug('Constructor called');
        System.debug('FieldSet Name: ' + fieldSetName);
        System.debug('Filters JSON: ' + filtersJSON);
        System.debug('Selected Fields JSON: ' + selectedFieldsJSON);
    }
    
    public Database.QueryLocator start(Database.BatchableContext bc) {
        
        System.debug('START METHOD CALLED');
        String userId = UserInfo.getUserId();
        
        // Get user's selected fields from Custom Metadata
        // List<Zeroclick_Selected_Column__mdt> metadataRecords = [
        //     SELECT Lead_selected_fields__c FROM Zeroclick_Selected_Column__mdt WHERE User_ID__c = :userId LIMIT 1];
        
        // if (metadataRecords.isEmpty()) {
        //     throw new AuraHandledException( 'No selected fields were found for the current user.' );
        // }
        
        // String selectedFieldsJSON = metadataRecords[0].Lead_selected_fields__c;
        // System.debug('Selected Fields JSON: ' + selectedFieldsJSON);

        String selectedFieldsJSON;
        if (Test.isRunningTest() && String.isNotBlank(testSelectedFieldsJSON)) {

            selectedFieldsJSON = testSelectedFieldsJSON;

        } else {

            List<Zeroclick_Selected_Column__mdt> metadataRecords = [
                SELECT Lead_selected_fields__c
                FROM Zeroclick_Selected_Column__mdt
                WHERE User_ID__c = :userId
                LIMIT 1
            ];

            if (metadataRecords.isEmpty()) {
                throw new AuraHandledException(
                    'No selected fields were found for the current user.'
                );
            }

            selectedFieldsJSON =
                metadataRecords[0].Lead_selected_fields__c;
        }
        
        // Convert JSON into Apex objects
        List<Object> rawFields = (List<Object>) JSON.deserializeUntyped(selectedFieldsJSON);
        
        // Get valid Lead fields
        Map<String, Schema.SObjectField> leadFields = Schema.SObjectType.Lead.fields.getMap();
        
        for (Object obj : rawFields) {
            Map<String, Object> fieldData = (Map<String, Object>) obj;
            String apiName =(String) fieldData.get('apiName');
            String label = (String) fieldData.get('label');
            
            if (String.isBlank(apiName)) {
                continue;
            }
            
            // Validate field
            if (!leadFields.containsKey(apiName)) {
                throw new AuraHandledException('Invalid Lead field: ' + apiName );
            }
            
            // API name used for querying Lead
            selectedApiNames.add(apiName);
            
            // Label used in CSV
            if (String.isNotBlank(label)) {
                headers.add(label);
            } else {
                headers.add(apiName);
            }
        }
        
        if (selectedApiNames.isEmpty()) {
            throw new AuraHandledException( 'No fields were selected for export.' );
        }
        
        System.debug('Selected API Names: ' + selectedApiNames );
        System.debug( 'CSV Headers: ' + headers );
        
        String query = 'SELECT ' + String.join(selectedApiNames, ',') + ' FROM Lead';
        System.debug(  'Generated Query: ' + query );
        
        return Database.getQueryLocator(query);
    }
    
    public void execute(Database.BatchableContext bc, List<Lead> scope) {
        
        System.debug('EXECUTE METHOD CALLED');
        System.debug('Scope Size: ' + scope.size());
        
        Integer rowCount = 0;
        
        for (Lead l : scope) {
            List<String> row = new List<String>();
            System.debug( 'Processing Lead Id: ' + l.Id);
            
            for (String field : selectedApiNames) {
                Object val = l.get(field);
                System.debug('Field: ' + field +' | Value: ' + val );
                String value = val != null ? String.valueOf(val).replace('"', '""'): '';
                row.add('"' + value + '"');
            }
            
            String csvRow = String.join(row, ',') + '\n';
            csvData += csvRow;
            
            System.debug( 'Generated CSV Row: ' + csvRow);
            rowCount++;
        }
        System.debug('Total Rows Processed: ' + rowCount);
        System.debug( 'Current CSV Data Length: ' + csvData.length());
    }
    
    public void finish(Database.BatchableContext bc) {
        
        System.debug('FINISH METHOD CALLED');
        
        // Add headers at top
        String headerRow = String.join(headers, ',') + '\n';
        System.debug('Header Row: ' + headerRow);
        
        csvData = headerRow + csvData;
        
        System.debug('Final CSV Data Length: ' + csvData.length());
        
        ContentVersion cv = new ContentVersion();
        cv.Title = 'Lead_Export_' + DateTime.now().format('yyyyMMdd_HHmmss');
        cv.PathOnClient = cv.Title + '.csv';
        cv.VersionData = Blob.valueOf(csvData);
        cv.IsMajorVersion = true;
        
        System.debug('Creating ContentVersion with Title: ' + cv.Title);
        insert cv;
        if(cv != null){
            CSVUtils.sendSuccessExportEmail(cv.Id);
        }
        
        
        System.debug('ContentVersion Inserted Successfully. Id: ' + cv.Id);
    }
}