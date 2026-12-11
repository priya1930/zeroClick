// public with sharing class CSVImportController {

//     @AuraEnabled
//     public static String importCSV(String csvBody) {
//         try {
//             if (String.isBlank(csvBody)) {
//                 return 'ERROR: CSV is empty.';
//             }

//             ContentVersion cv = new ContentVersion(
//                 Title = 'LeadImport',
//                 PathOnClient = 'LeadImport.csv',
//                 VersionData = Blob.valueOf(csvBody)
//             );
//             System.debug('cv :: '+  cv);
//             insert cv;
//             Database.executeBatch(new CSVLeadBatch(cv.Id), 200);

//             return 'SUCCESS';
//         }

//         catch (Exception ex) {
//             System.debug('eneter in catch ');
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameCSVImportController,
//                 GlobalConstants.MethodNameImportCSV,
//                 GlobalConstants.ErrorHigh,
//                 ex,
//                 'Error comes from apex'
//             );

//             return 'ERROR: Data Not Imported';
//         }
//     }
// }

public with sharing class CSVImportController {
    @TestVisible
    private static Boolean bypassImportPermissionCheckForTest = false;
    @TestVisible
    private static Boolean forceImportPermissionDeniedForTest = false;

    public static Boolean userCanImport() {
        if (Test.isRunningTest() && forceImportPermissionDeniedForTest) {
            return false;
        }
        return (Test.isRunningTest() && bypassImportPermissionCheckForTest)
            || FeatureManagement.checkPermission('Export_Import_CSV');
    }

        private static Integer countCsvDataRows(String csvBody) {
            if (String.isBlank(csvBody)) return 0;
            
            Integer count = 0;
            Integer idx = 0;
            Integer len = csvBody.length();
            
            while (idx < len) {
                Integer nl = csvBody.indexOf('\n', idx);
                
                if (nl == -1) {
                    // last line, no trailing newline
                    String line = csvBody.substring(idx, len);
                    if (String.isNotBlank(line.replace('\r', ''))) {
                        count++;
                    }
                    break;
                } else {
                    String line = csvBody.substring(idx, nl);
                    if (String.isNotBlank(line.replace('\r', ''))) {
                        count++;
                    }
                    idx = nl + 1;
                }
            }
            
            return count > 0 ? count - 1 : 0;
    }

    // Builds an AuraHandledException whose getMessage() returns the message. Without setMessage,
    // getMessage() returns "Script-thrown exception" outside Lightning, which is what
    // CSVImportRestController (the React CSV Import page) would otherwise show users.
    private static AuraHandledException userError(String message) {
        AuraHandledException error = new AuraHandledException(message);
        error.setMessage(message);
        return error;
    }

    // Import CSV and return Batch Job Id
    @AuraEnabled
    public static Id importCSV(String csvBody) {
        if (!userCanImport()) {
            throw userError('You don\'t have permission to upload lead data. Please contact your manager.');
        }
        if(String.isBlank(csvBody)) {
            throw userError('CSV is empty.');
        }
        
      Integer totalDataRows = countCsvDataRows(csvBody);
        if (totalDataRows > 50000) {
            throw userError('You can upload upto 50,000 records.');
        }

        try {
            // Save CSV in ContentVersion
            ContentVersion cv = new ContentVersion(
                Title = 'LeadImport_' + Datetime.now().getTime(),
                PathOnClient = 'LeadImport.csv',
                VersionData = Blob.valueOf(csvBody) 
            );
            insert cv;

            // Execute Batch & return Job Id
            Id jobId = Database.executeBatch(new CSVLeadBatch(cv.Id), 200);
            return jobId;

        } catch(Exception ex) {
            GenericErrorLog.logException(GlobalConstants.ClassNameCSVImportController, GlobalConstants.MethodNameImportCSV,
                GlobalConstants.ErrorHigh,ex,'Error importing CSV');
            throw userError('Data import failed: ' + ex.getMessage());
        }
    }

    // Poll Batch Status
    @AuraEnabled
    public static AsyncApexJob getBatchStatus(Id jobId) {
        return [
            SELECT Id,CreatedDate,CreatedBy.Name,JobType,ApexClassId,Status,JobItemsProcessed, TotalJobItems, NumberOfErrors, CompletedDate,ExtendedStatus
                FROM AsyncApexJob WHERE Id = :jobId LIMIT 1];
    }

    @AuraEnabled(cacheable=true)
    public static List<AsyncApexJob> getApexJobData(){
        return [SELECT Id,CreatedDate,CreatedBy.Name,JobType,ApexClassId,Status,JobItemsProcessed, TotalJobItems, NumberOfErrors, CompletedDate,ExtendedStatus
                FROM AsyncApexJob WHERE ApexClass.Name = 'CSVLeadBatch' ORDER BY CreatedDate desc];
    }
}