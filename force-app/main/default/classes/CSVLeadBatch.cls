// /**
// * @File Name : CSVLeadBatch.cls
// * @Description :
// * @Author :
// * @Last Modified By : Chander kant
// * @Last Modified On : November 21, 2025
// * @Modification Log :
// *==============================================================================
// * Ver | Date | Author | Modification
// *==============================================================================
// * 1.0 | November 21, 2025 |   | Initial Version
// **/


// public with sharing class CSVLeadBatch implements Database.Batchable<String>, Database.Stateful {

//     private String csvContent;
//     private List<String> headerList; // Store header ONCE

//     public CSVLeadBatch(Id contentVersionId) {
//         try {
//             System.debug('excute batch from CSV Lead Batch');
//             ContentVersion cv = [
//                 SELECT VersionData 
//                 FROM ContentVersion 
//                 WHERE Id = :contentVersionId
//                 LIMIT 1
//             ];
//             csvContent = cv.VersionData.toString().replace('\r', '');
//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.CSVLeadBatch_Constructor,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 'Error loading CSV content from ContentVersion'
//             );
//         }
//     }

//     public Iterable<String> start(Database.BatchableContext bc) {
//         try {
//             return splitLines(csvContent);
//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.MethodNameStart,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 'Error splitting CSV in start()'
//             );
//             return new List<String>();
//         }
//     }

//     public void execute(Database.BatchableContext bc, List<String> scope) {

//         try {

//             if (scope.isEmpty()) return;

//             // Set header once
//             if (headerList == null) {
//                 headerList = CSVUtils.parseLine(scope[0]);
//             }

//             List<Lead> leadsToInsert = new List<Lead>();

//             // Only skip first row for first chunk
//             Integer startIndex = (headerList != null && headerList[0].equals(scope[0])) ? 1 : 0;

//             for (Integer i = startIndex; i < scope.size(); i++) {

              
//                     List<String> rowValues = CSVUtils.parseLine(scope[i]);
//                     Lead ld = CSVUtils.mapLead(headerList, rowValues);
//                     if (ld != null) leadsToInsert.add(ld);
//             }

//             if (!leadsToInsert.isEmpty()) {
              
//                     System.debug('leadsToInsert::253:: '+ leadsToInsert);                
//                         Database.SaveResult[] results = Database.insert(leadsToInsert, false);
//                         System.debug('results:::244::  '+ results);
//                     // Log failed saves
//                     for (Integer j = 0; j < results.size(); j++) {
//                         if (!results[j].isSuccess()) {
//                             for (Database.Error err : results[j].getErrors()) {
//                                 GenericErrorLog.logException(
//                                     GlobalConstants.ClassNameCSVLeadBatch,
//                                     GlobalConstants.ErrorWhileInsertLeadInExecuteMethod,
//                                     GlobalConstants.ErrorMedium,
//                                     null,
//                                     'Insert error: ' + err.getMessage()
//                                 );
//                             }
//                         }
//                     }
//             }

//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                   GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.MethodNameExecute,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 'General execute() exception'
//             );
//         }
//     }

//     public void finish(Database.BatchableContext bc) {
//         try {
//             System.debug('### CSV Import Completed Successfully.');
//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                  GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.MethodNameFinish,
//                 GlobalConstants.ErrorLow,
//                 e,
//                 'Error during finish()'
//             );
//         }
//     }

//     private List<String> splitLines(String txt) {
//         try {
//             List<String> lines = new List<String>();
//             String buffer = '';

//             for (Integer i = 0; i < txt.length(); i++) {
//                 String c = txt.substring(i, i+1);
//                 if (c == '\n') {
//                     lines.add(buffer);
//                     buffer = '';
//                 } else {
//                     buffer += c;
//                 }
//             }
//             if (buffer != '') lines.add(buffer);

//             return lines;

//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.MethodNameSplitLines,
//                 GlobalConstants.ErrorMedium,
//                 e,
//                 'Error splitting CSV text into lines'
//             );
//             return new List<String>();
//         }
//     }
// }


public with sharing class CSVLeadBatch
    implements Database.Batchable<String>, Database.Stateful {

    private String csvContent;
    private List<String> headerList;

   
private List<String> successRows = new List<String>();


    // 🔹 UPDATED: store failed CSV rows instead of Lead records
    private List<Map<String, String>> failedRows = new List<Map<String, String>>();

    public Integer successCount = 0;
    private String fileName = 'LeadImport.csv';

    // ------------------------------------------------------------
    // CONSTRUCTOR
    // ------------------------------------------------------------
    public CSVLeadBatch(Id contentVersionId) {
        try {
            ContentVersion cv = [
                SELECT VersionData, Title
                FROM ContentVersion
                WHERE Id = :contentVersionId
                LIMIT 1
            ];
            csvContent = cv.VersionData.toString().replace('\r','');
            fileName = cv.Title + '.csv';
            System.debug('debug line :: 194 '+fileName );
            
        } catch(Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameCSVLeadBatch,
                GlobalConstants.CSVLeadBatch_Constructor,
                GlobalConstants.ErrorHigh,
                e,
                'Error loading CSV content'
            );
        }
    }

    // ------------------------------------------------------------
    // START       output : ["Name,Email","John,john@test.com","Mary,mary@test.com","Tom,tom@test.com"]
    // ------------------------------------------------------------
    public Iterable<String> start(Database.BatchableContext bc) {
        system.debug('debug line :: 202' + splitLines(csvContent));
        return splitLines(csvContent);       
    }

    // ------------------------------------------------------------
    // EXECUTE
    // ------------------------------------------------------------                      //scope contains a batch of CSV lines.
    public void execute(Database.BatchableContext bc, List<String> scope) {
			system.debug('debug line :: 210' + scope);
        if (scope.isEmpty()) return;

        // Set header only once
        if (headerList == null) {
            headerList = CSVUtils.parseLine(scope[0]);   //"FirstName,LastName,Email"->["FirstName","LastName","Email"]
            system.debug('debug line ::216' + headerList);   // headerList - CSV header row  
        }

        List<Lead> leadsToInsert = new List<Lead>();
        Map<Integer, String> indexToCsvRow = new Map<Integer, String>();

        Integer startIndex = (headerList != null && scope[0] == String.join(headerList, ',')) ? 1 : 0;

        	//CSVUtils.parseLine(...) is a method that takes a single CSV row (string) and splits it into individual values (columns).
        	//John,Doe,john@test.com ->["John", "Doe", "john@test.com"]
        for (Integer i = startIndex; i < scope.size(); i++) {
            List<String> rowValues = CSVUtils.parseLine(scope[i]);
            Lead ld = CSVUtils.mapLead(headerList, rowValues);

            if (ld != null) {
                leadsToInsert.add(ld);
                indexToCsvRow.put(leadsToInsert.size() - 1, scope[i]);
            }
        }
            system.debug('leadsToInsert::247'+leadsToInsert);
        if (!leadsToInsert.isEmpty()) {
            system.debug('inside if :: 249');
            Database.SaveResult[] results = Database.insert(leadsToInsert, false);

            for (Database.SaveResult sr : results) {
                {   System.debug('Inserted record Id: 253' );  }    
            }
            
            for (Integer i = 0; i < results.size(); i++) {
                if (results[i].isSuccess()) {
                    successCount++;
                    successRows.add(indexToCsvRow.get(i));
                } else {
                    Map<String, String> failed = new Map<String, String>();
                    failed.put(
                        'error',
                        results[i].getErrors()[0].getMessage()
                    );
                    failed.put(
                        'row',
                        indexToCsvRow.get(i)
                    );
                    failedRows.add(failed);

                    for (Database.Error err : results[i].getErrors()) {
                        GenericErrorLog.logException( GlobalConstants.ClassNameCSVLeadBatch, GlobalConstants.ErrorWhileInsertLeadInExecuteMethod,
                            GlobalConstants.ErrorMedium, null, 'Insert error: ' + err.getMessage() );
                    }
                }
            }
        }
    }

    // ------------------------------------------------------------
    // FINISH
    // ------------------------------------------------------------
    public void finish(Database.BatchableContext bc) {
        
		System.debug('debug line - its working '  );
        System.debug('CSV Import Completed. Success: '+ successCount +', Failed: '+ failedRows.size());

        if (!failedRows.isEmpty()) {
            CSVUtils.sendFailureEmail(failedRows,headerList, fileName);
        }
        else {   CSVUtils.sendSuccessEmail(successCount, fileName);     }
    }

    // ------------------------------------------------------------
    // SPLIT CSV INTO LINES         
    // ------------------------------------------------------------
    // It converts a comma-separated string into an array/list of individual values.
    // input :txt = "Pencil\nPen"  ouptut :["Pencil", "Pen"]
    // 
    private List<String> splitLines(String txt) {
        List<String> lines = new List<String>();
        if (String.isBlank(txt)) return lines;
        
        Integer idx = 0;
        Integer len = txt.length();
        
        while (idx < len) {
            Integer nl = txt.indexOf('\n', idx);
            if (nl == -1) {
                lines.add(txt.substring(idx, len));
                break;
            } else {
                lines.add(txt.substring(idx, nl));
                idx = nl + 1;
            }
        }
        return lines;
    }
}


// public with sharing class CSVLeadBatch
//     implements Database.Batchable<String>, Database.Stateful {

//     private String csvContent;
//     private List<String> headerList;

//     private List<String> successRows = new List<String>();

//     // 🔹 store failed CSV rows instead of Lead records
//     private List<Map<String, String>> failedRows = new List<Map<String, String>>();

//     public Integer successCount = 0;
//     private String fileName = 'LeadImport.csv';
//     //CSV format dummy data
//     /*FirstName,LastName,Email,Phone,Company    ---- this is header
// 	John,Smith,john.smith@example.com,555-123-4567,Acme Corp
// 	Emily,Johnson,emily.johnson@example.com,555-234-5678,Globex Inc
// 	Michael,Brown,michael.brown@example.com,555-345-6789,Initech
// 	Sarah,Davis,sarah.davis@example.com,555-456-7890,Umbrella LLC
// 	David,Wilson,david.wilson@example.com,555-567-8901,Stark Industries*/

//     // ------------------------------------------------------------
//     // CONSTRUCTOR
//     // ------------------------------------------------------------
//     public CSVLeadBatch(Id contentVersionId) {
//         try {
//             ContentVersion cv = [
//                 SELECT VersionData, Title
//                 FROM ContentVersion
//                 WHERE Id = :contentVersionId
//                 LIMIT 1
//             ];
//             csvContent = cv.VersionData.toString().replace('\r', '');
//             fileName = cv.Title + '.csv';
//             System.debug('debug line :: 194 ' + fileName);

//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.CSVLeadBatch_Constructor,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 'Error loading CSV content'
//             );
//         }
//     }

//     // ------------------------------------------------------------
//     // START
//     // ------------------------------------------------------------
//     public Iterable<String> start(Database.BatchableContext bc) {
//         List<String> lines = splitLines(csvContent);
//         System.debug('debug line :: 202 total lines = ' + lines.size());
//         return lines;
//     }

//     // ------------------------------------------------------------
//     // EXECUTE  -- scope contains a batch of CSV lines
//     // ------------------------------------------------------------
//     public void execute(Database.BatchableContext bc, List<String> scope) {
//         System.debug('debug line :: 210 scope size = ' + scope.size());
//         if (scope.isEmpty()) return;

//         try {
//             // Set header only once
//             if (headerList == null) {
//                 headerList = CSVUtils.parseLine(scope[0]);
//                 System.debug('debug line ::216 header = ' + headerList);
//             }

//             List<Lead> leadsToInsert = new List<Lead>();
//             Map<Integer, String> indexToCsvRow = new Map<Integer, String>();

//             Integer startIndex =
//                 (headerList != null && scope[0] == String.join(headerList, ','))
//                 ? 1
//                 : 0;

//             for (Integer i = startIndex; i < scope.size(); i++) {
//                 if (String.isBlank(scope[i])) continue; // skip empty trailing lines

//                 List<String> rowValues = CSVUtils.parseLine(scope[i]);
//                 Lead ld = CSVUtils.mapLead(headerList, rowValues);

//                 if (ld != null) {
//                     leadsToInsert.add(ld);
//                     indexToCsvRow.put(leadsToInsert.size() - 1, scope[i]);
//                 } else {
//                     // row failed to map into a Lead at all
//                     Map<String, String> failed = new Map<String, String>();
//                     failed.put('error', 'Row could not be mapped to a Lead');
//                     failed.put('row', scope[i]);
//                     failedRows.add(failed);
//                 }
//             }

//             System.debug('leadsToInsert :: 247 ' + leadsToInsert.size());

//             if (!leadsToInsert.isEmpty()) {
//                 Database.SaveResult[] results = Database.insert(leadsToInsert, false);

//                 for (Integer i = 0; i < results.size(); i++) {
//                     if (results[i].isSuccess()) {
//                         successCount++;
//                         successRows.add(indexToCsvRow.get(i));
//                     } else {
//                         Map<String, String> failed = new Map<String, String>();
//                         failed.put('error', results[i].getErrors()[0].getMessage());
//                         failed.put('row', indexToCsvRow.get(i));
//                         failedRows.add(failed);

//                         for (Database.Error err : results[i].getErrors()) {
//                             GenericErrorLog.logException(
//                                 GlobalConstants.ClassNameCSVLeadBatch,
//                                 GlobalConstants.ErrorWhileInsertLeadInExecuteMethod,
//                                 GlobalConstants.ErrorMedium,
//                                 null,
//                                 'Insert error: ' + err.getMessage()
//                             );
//                         }
//                     }
//                 }
//             }
//         } catch (Exception e) {
//             // Catch anything unexpected (limits, null pointer, parsing errors, etc.)
//             // so one bad chunk doesn't silently kill the whole batch.
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameCSVLeadBatch,
//                 GlobalConstants.ErrorWhileInsertLeadInExecuteMethod,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 'Batch execute failed: ' + e.getMessage()
//             );

//             Map<String, String> failed = new Map<String, String>();
//             failed.put('error', 'Execute chunk failed: ' + e.getMessage());
//             failed.put('row', String.join(scope, ' | '));
//             failedRows.add(failed);
//         }
//     }

//     // ------------------------------------------------------------
//     // FINISH
//     // ------------------------------------------------------------
//     public void finish(Database.BatchableContext bc) {
//         System.debug('debug line - its working');
//         System.debug('CSV Import Completed. Success: ' + successCount + ', Failed: ' + failedRows.size());

//         if (!failedRows.isEmpty()) {
//             CSVUtils.sendFailureEmail(failedRows, headerList, fileName);
//         } else {
//             CSVUtils.sendSuccessEmail(successCount, fileName);
//         }
//     }

//     // ------------------------------------------------------------
//     // SPLIT CSV INTO LINES
//     // ------------------------------------------------------------
//     // input: "Pencil\nPen"  ->  ["Pencil", "Pen"]
//     private List<String> splitLines(String txt) {
//         if (String.isBlank(txt)) return new List<String>();

//         List<String> rawLines = txt.split('\n');
//         List<String> lines = new List<String>();

//         for (String line : rawLines) {
//             if (String.isNotBlank(line)) {
//                 lines.add(line);
//             }
//         }
//         return lines;
//     }
// }