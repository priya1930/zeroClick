/**
* @File Name : CSVUtils.cls
* @Description :
* @Author : Chander kant
* @Last Modified By :
* @Last Modified On : November 21, 2025
* @Modification Log :
*==============================================================================
* Ver | Date | Author | Modification
*==============================================================================
* 1.0 | November 21, 2025 |   | Initial Version
**/
//We create CSV Utilities (or custom CSV parsers) to automate the parsing, transformation, and exporting of tabular data

public class CSVUtils {
   
    public static List<String> parseLine(String line) {
        List<String> out = new List<String>();
		       
        try {
            if (line == null) {                
                return out;                
            }

            String cur = '';
            Boolean quote = false;

            for(Integer i = 0; i < line.length(); i++) {
                    String c = line.substring(i, i+1);

                    if (c == '"') {			 
                        if (quote && i + 1 < line.length() && line.substring(i + 1, i + 2) == '"') {
                            cur += '"';
                            i++;
                        } else {
                            quote = !quote;
                        }
                  	}
                	else if (c == ',' && !quote) {
                        out.add(cur);
                        cur = '';
					}
                	else {    cur += c;    }
            }
            	out.add(cur);
               	return out;
        } catch (Exception e) {
            GenericErrorLog.logException( GlobalConstants.ClassNameCSVUtils, GlobalConstants.MethodNameParseLine, GlobalConstants.ErrorHigh, e, 'General failure in parseLine()');
            return new List<String>();
        }
    }
    public static Lead mapLead(List<String> headers, List<String> values) {
        try {
            if (values == null || values.isEmpty()) return null;
            if (headers == null || headers.isEmpty()) return null;
            
            Lead l = new Lead();
            Boolean anyValueSet = false;
            
            Map<String, Schema.SObjectField> fieldMap = Schema.SObjectType.Lead.fields.getMap();
            
            for (Integer i = 0; i < headers.size() && i < values.size(); i++) {
                
                String header = headers[i];    System.debug('line debug :: 77'+ header);
                String value  = values[i];	   System.debug('line debug :: 77'+ value);
                
                if (header == null) continue;
                header = header.trim();
                
                if (String.isBlank(header)) continue;
                
                if (value == null) value = '';
                value = value.trim();
                
                Schema.SObjectField matchedField = null;
                
                if (fieldMap.containsKey(header)) {
                    matchedField = fieldMap.get(header);
                } else {
                    String lower = header.toLowerCase();
                    for (String api : fieldMap.keySet()) {
                        if (api.toLowerCase() == lower) {
                            matchedField = fieldMap.get(api);
                            break;
                        }
                    }
                }
                
                if (matchedField == null) continue;
                
                Schema.DescribeFieldResult d = matchedField.getDescribe();
                String apiName = d.getName();
                
                if (d.isCalculated() || d.isAutoNumber() || !d.isUpdateable()) {
                    continue;
                }
                
                Schema.DisplayType t = d.getType();
                
                if (String.isBlank(value)) {
                    l.put(apiName, null);
                }
                else if (t == Schema.DisplayType.Integer) {
                    l.put(apiName, Integer.valueOf(value));
                }
                else if (t == Schema.DisplayType.Double ||
                         t == Schema.DisplayType.Currency ||
                         t == Schema.DisplayType.Percent) {
                             l.put(apiName, Decimal.valueOf(value));
                 }
                else if (t == Schema.DisplayType.Boolean) {
                    String v = value.toLowerCase();
                    l.put(apiName, (v == 'true' || v == '1' || v == 'yes' || v == 'y'));
                }
                else if (t == Schema.DisplayType.Date) {
                    l.put(apiName, Date.valueOf(value));
                }
                else if (t == Schema.DisplayType.Datetime) {
                    l.put(apiName, Datetime.valueOf(value));
                }
                else {
                    l.put(apiName, value);
                }
                anyValueSet = true;
            }
            if (!anyValueSet) {
                return null;
            }
            if (String.isBlank(l.Company)) {
                l.Company = 'Not Provided';
            }
            return l;
        } catch (Exception e) {
            GenericErrorLog.logException(GlobalConstants.ClassNameCSVUtils, GlobalConstants.MethodNameMapLead,
                GlobalConstants.ErrorHigh, e ,'Failure in mapLead()');
            return null;
        }
    }

        // ------------------------------------------------------------
    // SEND FAILED RECORDS EMAIL (CSV FORMAT)
    // ------------------------------------------------------------
// public static void sendFailureEmail( List<Map<String, String>> failedRows, List<String> headerList, String fileName) {
//     try {
//         System.debug('fileName ::: ' + fileName);
//         System.debug('failedRows ::: ' + JSON.serializePretty(failedRows));
//         System.debug('headerList ::: ' + JSON.serializePretty(headerList));

//         if (failedRows == null || failedRows.isEmpty()) return;

//         // ------------------------------------------------
//         // Build dynamic headers + Error at LAST
//         // ------------------------------------------------
//         List<String> headers = new List<String>();
//         headers.addAll(headerList);
//         headers.add('Error'); // Error column last

//         List<String> csvLines = new List<String>();
//         csvLines.add(String.join(headers, ',')); // header row

//         // ------------------------------------------------
//         // Add failed records
//         // ------------------------------------------------
//         for (Map<String, String> row : failedRows) {
//             String errorMsg = row.get('error');
//             String rowData  = row.get('row');

//             // Parse original CSV row
//             List<String> fields = CSVUtils.parseLine(rowData);

//             List<String> line = new List<String>();

//             // Add CSV field values in original order
//             for (String f : fields) {
//                 line.add('"' + f.replace('"', '""') + '"');
//             }

//             // Add error LAST
//             line.add('"' + errorMsg.replace('"', '""') + '"');

//             csvLines.add(String.join(line, ','));
//         }

//         // ------------------------------------------------
//         // Convert CSV to Blob
//         // ------------------------------------------------
//         String csvContent = String.join(csvLines, '\n');
//         Blob csvBlob = Blob.valueOf(csvContent);

//         // ------------------------------------------------
//         // Create attachment
//         // ------------------------------------------------
//         Messaging.EmailFileAttachment attachment =
//             new Messaging.EmailFileAttachment();
//         attachment.setFileName(
//             fileName.replace('.csv', '_FailedRecords.csv')
//         );
//         attachment.setBody(csvBlob);
//         attachment.setContentType('text/csv');

//         // ------------------------------------------------
//         // Send Email
//         // ------------------------------------------------
//         Messaging.SingleEmailMessage mail =
//             new Messaging.SingleEmailMessage();
//         mail.setToAddresses(
//             new String[] { UserInfo.getUserEmail() }
//         );
//         mail.setSubject(
//             'CSV Lead Import – Failed Records (' + fileName + ')'
//         );
//         mail.setPlainTextBody(
//             'Please find attached the failed records from the CSV import.'
//         );
//         mail.setFileAttachments(
//             new Messaging.EmailFileAttachment[] { attachment }
//         );

//         Messaging.sendEmail(
//             new Messaging.SingleEmailMessage[] { mail }
//         );

//     } catch (Exception e) {
//         GenericErrorLog.logException(
//             GlobalConstants.ClassNameCSVUtils,
//             'sendFailureEmail',
//             GlobalConstants.ErrorHigh,
//             e,
//             'Failed to send CSV failure email'
//         );
//     }
// }
public static void sendFailureEmail(List<Map<String, String>> failedRows, List<String> headerList, String fileName){
    try {
        if (failedRows == null || failedRows.isEmpty()) return;
        Integer failedCount = failedRows.size();
        // ------------------------------------------------
        // Build headers
        // ------------------------------------------------
        List<String> headers = new List<String>();
        headers.addAll(headerList);
        headers.add('Error');
        List<String> csvLines = new List<String>();
        csvLines.add(String.join(headers, ','));
        for (Map<String, String> row : failedRows) {
            List<String> fields = CSVUtils.parseLine(row.get('Error'));
            List<String> line = new List<String>();
            for (String f : fields) {
                line.add('"' + f.replace('"', '""') + '"');
            }
            line.add('"' + row.get('Error').replace('"', '""') + '"');
            csvLines.add(String.join(line, ','));
        }
        // ------------------------------------------------
        // CSV Blob
        // ------------------------------------------------
        Blob csvBlob = Blob.valueOf(String.join(csvLines, '\n'));
        // ------------------------------------------------
        // Attachment
        // ------------------------------------------------
        String failedFileName = fileName.replace('.csv', '_FailedRecords.csv');
        Messaging.EmailFileAttachment attachment = new Messaging.EmailFileAttachment();
            attachment.setFileName(failedFileName);
            attachment.setBody(csvBlob);
            attachment.setContentType('text/csv');
        // ------------------------------------------------
        // VF Email Template (safe lookup — does NOT throw if missing)
        // ------------------------------------------------
        List<EmailTemplate> templates = [SELECT Id, Subject, HtmlValue, Body FROM EmailTemplate WHERE DeveloperName = 'Failed_Lead_Import' LIMIT 1 ];
        EmailTemplate et = templates.isEmpty() ? null : templates[0];
        System.debug('et:::307:: ' + et);

        Messaging.SingleEmailMessage mail = new Messaging.SingleEmailMessage();

        if (et != null) {
            // Template found — use it as originally intended
            mail.setTemplateId(et.Id);
        } else {
            // Fallback: template not found/deployed in this org — build the
            // email directly so the failure notification still goes out.
            System.debug('Failed_Lead_Import template not found — falling back to inline email body.');
            mail.setSubject('CSV Import Failed – ' + failedCount + ' Records (' + failedFileName + ')');
            mail.setPlainTextBody(
                'The CSV import failed for ' + failedCount + ' record(s). ' +
                'See the attached file for details on each failed row and its error.'
            );
        }

        System.debug('UserInfo.getUserId()::311:: ' + UserInfo.getUserId());
        // REQUIRED: User as recipient
        mail.setTargetObjectId(UserInfo.getUserId());
        mail.setSaveAsActivity(false);
        // Attach the CSV
        mail.setFileAttachments(new Messaging.EmailFileAttachment[] { attachment });
        // OPTIONAL: override subject dynamically (applies whether or not a template is used)
        mail.setSubject('CSV Import Failed – ' + failedCount + ' Records (' + failedFileName + ')');
        System.debug('ABOUT TO SEND EMAIL ::311::');
        Messaging.sendEmail(new Messaging.SingleEmailMessage[] { mail });
    } catch (Exception e) {
        GenericErrorLog.logException( GlobalConstants.ClassNameCSVUtils,'sendFailureEmail',GlobalConstants.ErrorHigh, e,'Failed to send CSV failure email');
    }
}
    
public static void sendSuccessEmail(Integer successCount, String fileName){
    try {
        Messaging.SingleEmailMessage mail = new Messaging.SingleEmailMessage();
            mail.setToAddresses( new String[] { UserInfo.getUserEmail() });
            mail.setSubject('CSV Lead Import – Completed Successfully (' + fileName + ')' );
            mail.setPlainTextBody( 'CSV import completed successfully.\n\n' +'Total Records Inserted: ' + successCount + '\n\n' + 'No errors were found.' );
            Messaging.sendEmail(new Messaging.SingleEmailMessage[] { mail });
    } catch (Exception e) {
        GenericErrorLog.logException(GlobalConstants.ClassNameCSVUtils,'sendSuccessEmail', GlobalConstants.ErrorHigh, e, 'Failed to send CSV success email');
    	}
	}
    
    public static void sendSuccessExportEmail(String fileName ){
   
        Messaging.SingleEmailMessage mail = new Messaging.SingleEmailMessage();
        	mail.setToAddresses(new String[] {UserInfo.getUserEmail()});    //'recipient@example.com'     
        	mail.setSubject('CSV Lead Export – Completed Successfully');
        	mail.setPlainTextBody('Hi,\n\n' +'CSV Export completed successfully.\n\n'  +'Please find the attached file.\n\n' +'Regards,\n');
        List<Id> contentVersionIds = new List<Id>{ fileName };	
        	mail.setEntityAttachments(contentVersionIds);
        
        Messaging.SendEmailResult[] results =
            Messaging.sendEmail(new Messaging.SingleEmailMessage[] { mail });
        if (results == null || results.size() != 1 || !results[0].isSuccess()) {
            String errorMessage = 'Salesforce did not accept the export email.';
            if (results != null && results.size() == 1) {
                Messaging.SendEmailError[] errors = results[0].getErrors();
                if (errors.size() > 0) {
                    errorMessage = errors[0].getMessage();
                }
            }
            throw new AuraHandledException('Failed to send CSV export email: ' + errorMessage);
        }
	}   
}