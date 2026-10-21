/**
* @description  : InboundEmailService class to handle incoming email messages
*                 and create Leave__c records for employees based on email content.
* @author       : Shrawan Kumar
* @createdDate  : 13-06-2025
*/

public without sharing class InboundEmailService implements Messaging.InboundEmailHandler {
    public Messaging.InboundEmailResult handleInboundEmail(Messaging.inboundEmail email, Messaging.InboundEnvelope env) {
        Messaging.InboundEmailResult result = new Messaging.InboundEmailResult();
        
        try {
            // Step 1: Insert EmailMessage
            EmailMessage emailMsg = new EmailMessage(
                FromAddress = email.fromAddress,
                FromName = email.fromName,
                ToAddress = String.join(email.toAddresses, ','),
                HtmlBody = email.HtmlBody,
                TextBody = email.plainTextBody,
                Incoming = true,
                Subject = email.subject
            );
            insert emailMsg;
            
            // Step 2: Find a Contact with RecordType = 'Employee' and matching email
            List<Contact> contacts = [
                SELECT Id, Email, RecordType.DeveloperName 
                FROM Contact 
                WHERE Email = :email.fromAddress 
                AND RecordType.DeveloperName = :GlobalConstants.EMPLOYEE_RECORD_TYPE 
                LIMIT 1
            ];
            
            // Step 3: Proceed only if a matching Contact is found
            if (!contacts.isEmpty() &&
                email.subject != null &&
                (
                    email.subject.startsWith(GlobalConstants.LEAVE_REQUEST) || (email.fromAddress != null && email.fromAddress.toLowerCase().contains(GlobalConstants.DOMAIN_NAME))
                )) {
                    
                    Contact empContact = contacts[0];
                    Date startDate;
                    Date endDate;
                    
                    // Step 4: Extract dates from email body
                    List<Date> dates = new List<Date>();
                    if (email.plainTextBody != null) {
                        Pattern datePattern = Pattern.compile(GlobalConstants.DATE_PATTERN);
                        Matcher matcher = datePattern.matcher(email.plainTextBody);
                        
                        while (matcher.find()) {
                            try {
                                Integer day = Integer.valueOf(matcher.group(1));
                                Integer month = Integer.valueOf(matcher.group(2));
                                Integer year = Integer.valueOf(matcher.group(3));
                                dates.add(Date.newInstance(year, month, day));
                            } catch (Exception e) {
                                
                                List<Error_Log__c> errorLogRecord = new List<Error_Log__c>();
                                
                                Error_Log__c errorLog = new Error_Log__c(
                                    Class_Name__c     = GlobalConstants.INBOUND_EMAIL,
                                    Class_Method__c   = GlobalConstants.HANDLE_INBOUND_EMAIL,
                                    Exception_Type__c = e.getTypeName(),
                                    Error_Message__c  = e.getMessage(),
                                    Stack_Trace__c    = e.getStackTraceString(),
                                    User_Profile__c   = UserInfo.getUserId()
                                );                
                                errorLogRecord.add(errorLog);
                                
                                if(!errorLogRecord.isEmpty()) {
                                    GenericDMLHelper.insertsObjectList(
                                        errorLogRecord,
                                        GlobalConstants.INTEGRATION_EVENT_HANDLER,
                                        GlobalConstants.METHOD_NAME_INSERT_ERROR_LOG
                                    );
                                } 
                            }
                        }
                    }
                    
                    // Step 5: Set start and end dates
                    if (dates.size() >= 2) {
                        startDate = dates[0];
                        endDate = dates[1];
                    } else if (dates.size() == 1) {
                        startDate = dates[0];
                        endDate = dates[0];
                    } else {
                        String bodyLower = email.plainTextBody != null ? email.plainTextBody.toLowerCase() : '';
                        if (bodyLower.contains(GlobalConstants.TODAY)) {
                            startDate = Date.today();
                            endDate = Date.today();
                        } else if (bodyLower.contains(GlobalConstants.tomorrow)) {
                            startDate = Date.today().addDays(1);
                            endDate = Date.today().addDays(1);
                        }
                    }
                    
                    // Step 6: Insert Leave__c if dates found
                    if (startDate != null && endDate != null) {
                        Leave__c leave = new Leave__c();
                        leave.Contact__c = empContact.Id;
                        leave.Reason_for_Leaves__c = email.subject;
                        leave.From_Date__c = startDate;
                        leave.To_Date__c = endDate;
                        insert leave;
                    }
                }
            
            result.success = true;
        } catch (Exception e) {
            
                List<Error_Log__c> errorLogRecord = new List<Error_Log__c>();
                
                Error_Log__c errorLog = new Error_Log__c(
                    Class_Name__c     = GlobalConstants.INBOUND_EMAIL,
                    Class_Method__c   = GlobalConstants.HANDLE_INBOUND_EMAIL,
                    Exception_Type__c = e.getTypeName(),
                    Error_Message__c  = e.getMessage(),
                    Stack_Trace__c    = e.getStackTraceString(),
                    User_Profile__c   = UserInfo.getUserId()
                );                
                errorLogRecord.add(errorLog);
            
            if(!errorLogRecord.isEmpty()) {
                GenericDMLHelper.insertsObjectList(
                    errorLogRecord,
                    GlobalConstants.INTEGRATION_EVENT_HANDLER,
                    GlobalConstants.METHOD_NAME_INSERT_ERROR_LOG
                );
            }            
            result.success = false;
        }        
        return result;
    }
}