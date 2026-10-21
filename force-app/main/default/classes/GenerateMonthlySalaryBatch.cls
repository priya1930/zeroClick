/**
* @description  : Batch class to generate monthly Salary__c records for active employees on the last day of each month. It avoids duplicate
creation for the same month and sends email notifications using a predefined template. Errors are logged using the
Error_Log__c object.
* @author       : Shrawan Kumar
* @createdDate  : 16-06-2025
* LastModified By : Chander Kant
*/

global class GenerateMonthlySalaryBatch implements Database.Batchable<SObject>, Database.Stateful {
    
    global Database.QueryLocator start(Database.BatchableContext bc) {
        Id employeeRecordTypeId = Schema.SObjectType.Contact.getRecordTypeInfosByName()
            .get(GlobalConstants.EMPLOYEE_RECORD_TYPE).getRecordTypeId();
        return Database.getQueryLocator([
            SELECT Id, FirstName, LastName, Email, Basic_Salary__c, House_Rent_Allowance__c,
            Mode_of_Payment__c, Dearness_Allowance__c, Leave_Encashment__c, 
            EPF__c, Medical_Claim__c, Employee_Code__c, Department__c, 
            Designation__c, Date_of_Joining__c, Account_Number__c, Gender__c, 
            PAN__c, UAN__c, Salary__c, TDS__c
            FROM Contact
            WHERE RecordTypeId = :employeeRecordTypeId 
            AND IsActive__c = true
            AND Email != null
        ]);
    }
    
    global void execute(Database.BatchableContext bc, List<Contact> contacts) {
        try {
            if (contacts.isEmpty()) {
                return;
            }
            
            List<Salary__c> salariesToInsert = new List<Salary__c>();
            Map<Id, Contact> contactMap = new Map<Id, Contact>();
            
            for(Contact con : contacts) {
                contactMap.put(con.Id, con);
            }
            Set<Id> alreadyProcessed = !contactMap.isEmpty() ? currentMonthProcessedSalary(contactMap.keyset()) : currentMonthProcessedSalary(null);
            Map<Id, Decimal> leaveDaysMap = !contactMap.isEmpty() ? getLeaveCount(contactMap.keyset()) : getLeaveCount(null);
            for (Contact con : contacts) {
                if (alreadyProcessed != null && alreadyProcessed.contains(con.Id)) {
                    continue;
                } 
                try {
                    List<Salary__c> salaryList = constructEmployeeSalary(leaveDaysMap, con);
                    if (!salaryList.isEmpty() && salaryList != null) {
                        salariesToInsert.addAll(salaryList);
                    }
                } catch (Exception ex) {
                    logError(ex);
                }
            }
            if (!salariesToInsert.isEmpty()) {
                try {
                    insert salariesToInsert;
                    sendEmailMessage(salariesToInsert, contactMap);
                } catch (Exception e) {
                    logError(e);
                }
            }
            
        } catch (Exception e) {
            logError(e);
        }
    }
    
    /**
* Method Name  : logError
* Description  : This method takes exception and creates error log
*/
    private static void logError(Exception e) {
        try {
            Error_Log__c errorLog = new Error_Log__c(
                Class_Name__c     = GlobalConstants.MONTHLY_SALARY_BATCH,
                Class_Method__c   = GlobalConstants.EXECUTE,
                Exception_Type__c = e.getTypeName(),
                Error_Message__c  = e.getMessage(),
                Stack_Trace__c    = e.getStackTraceString(),
                User_Profile__c   = UserInfo.getUserId()
            );
            
            GenericDMLHelper.insertsObjectList(
                new List<Error_Log__c>{ errorLog },
                GlobalConstants.INTEGRATION_EVENT_HANDLER,
                GlobalConstants.METHOD_NAME_INSERT_ERROR_LOG
            );
        } catch (Exception logEx) {
        }
    }
    
    /**
* Method Name  : currentMonthProcessedSalary
* Description  : This method receives list of contactIds and returns Set of Processed Salary Id.
*/
    public static Set<Id> currentMonthProcessedSalary(Set<Id> contactIds) {
        Set<Id> alreadyProcessed = new Set<Id>();
        Set<Id> processedSalary = new Set<Id>();
        try {
            if(!contactIds.isEmpty() || contactIds != null) {
                for (Salary__c sal : [
                    SELECT Id, Contact__c 
                    FROM Salary__c 
                    WHERE Contact__c IN :contactIds 
                    AND CreatedDate = THIS_MONTH
                ]) {
                    alreadyProcessed.add(sal.Contact__c);
                }
            }
            
            if(!alreadyProcessed.isEmpty()) {
                processedSalary = alreadyProcessed;
            }
        } catch (Exception e) {
            logError(e);
            processedSalary = null;
        }
        return processedSalary;
    }
    
    /**
* Method Name  : constructEmployeeSalary
* Description  : This method leaveDaysMap, contact record and creates salary record accordingly.
*/
    public static List<Salary__c> constructEmployeeSalary (Map<Id, Decimal> leaveDaysMap, Contact con) {
        Integer daysInMonth = Date.daysInMonth(Date.today().year(), Date.today().month());
        Date today = Date.today();
        DateTime dt = DateTime.newInstance(today, Time.newInstance(0, 0, 0, 0));
        String currentMonthName = dt.format('MMMM');
        
        List<Salary__c> salariesToInsert = new List<Salary__c>();
        List<Salary__c> salaries = new List<Salary__c>();
        
        if(con == null) return null;
        Decimal basic = con.Basic_Salary__c != null ? con.Basic_Salary__c : 0;
        Decimal hra = con.House_Rent_Allowance__c != null ? con.House_Rent_Allowance__c : 0;
        Decimal da = con.Dearness_Allowance__c != null ? con.Dearness_Allowance__c : 0;
        Decimal epf = con.EPF__c != 0 ? con.EPF__c : 0;
        Decimal med = con.Medical_Claim__c != 0 ? con.Medical_Claim__c : 0;
        String modOfPay = String.isNotBlank(con.Mode_of_Payment__c) ? con.Mode_of_Payment__c : '';
        Decimal leaveCompensation = 0;
        Decimal tds = con.TDS__c != null ? con.TDS__c : 0;
        Decimal perDaySalary = con.Salary__c != null ? (con.Salary__c)/ daysInMonth : 0;
        Decimal leaveEncashment = con.Leave_Encashment__c != null ? con.Leave_Encashment__c : 0;
        
        Decimal leaveDays = leaveDaysMap != null && leaveDaysMap.containsKey(con.Id) ? leaveDaysMap.get(con.Id) : 0;
        Decimal payableDays = daysInMonth;
        Decimal leaveDeduction = 0;
        
        Decimal grossPay = Date.today().month() == 12 ? basic + hra + da + leaveEncashment : basic + hra + da;
        Decimal grossDeduction = epf + med + tds;
        try {
            Salary__c sal = new Salary__c(
                Contact__c = con.Id,
                Basic__c = basic,
                HRA__c = hra,
                DA__c = da,
                EPF__c = epf,
                TDS__c = tds,
                Medical_Claim__c = med,
                Leave_Deduction__c = leaveDeduction,
                Payable_Days__c = payableDays,
                Mode_of_Payment__c = modOfPay,
                Month__c = currentMonthName
            );
            salariesToInsert.add(sal);
            
            if(!salariesToInsert.isEmpty()) {
                salaries = salariesToInsert;
            }
        } catch (Exception e) {
            LogError(e);
            salaries = null;
        }
        return salaries;
    }
    
    /**
* Method Name  : getLeaveCount
* Description  : This method receives contactIds and returns Map of LeaveId and related no. of leave days.
*/
    public static Map<Id, Decimal> getLeaveCount(Set<Id> contactIds) {
        Map<Id, Decimal> leaveDaysMap = new Map<Id, Decimal> ();
        Map<Id, Decimal> leaveMap = new Map<Id, Decimal> ();
        
        try {
            if(!contactIds.isEmpty() || contactIds != null) {
                for (AggregateResult ar : [
                    SELECT Contact__c contactId, SUM(Total_Days__c) totalLeave
                    FROM Leave__c
                    WHERE Contact__c IN :contactIds
                    AND Leave_Approval__c = :GlobalConstants.APPROVED
                    GROUP BY Contact__c
                ]) {
                    leaveDaysMap.put((Id)ar.get('contactId'), (Decimal)ar.get('totalLeave'));
                }
            }
            if(!leaveDaysMap.isEmpty()) {
                leaveDaysMap = leaveDaysMap;
            }
            return leaveDaysMap;
        } catch (Exception e) {
            logError(e);
            leaveDaysMap = null;
        }
        return leaveDaysMap;
    }
    
    /**
* Method Name  : sendEmailMessage
* Description  : This method receives salaryList, contact Map and sends email to contact.
*/
    public static void sendEmailMessage(List<Salary__c> salaryList, Map<Id, Contact> contactMap) {
        EmailTemplate template = [
            SELECT Id FROM EmailTemplate 
            WHERE DeveloperName = :GlobalConstants.SALARY_INFO 
            LIMIT 1
        ];        
        List<Messaging.SingleEmailMessage> emailsToSend = new List<Messaging.SingleEmailMessage>();
        if(!salaryList.isEmpty()) {
            for (Salary__c salary : salaryList) {
                Contact contact = contactMap.get(salary.Contact__c);
                if (contact == null) continue;
                
                Messaging.SingleEmailMessage mail = new Messaging.SingleEmailMessage();
                mail.setTargetObjectId(contact.Id);
                mail.setTemplateId(template.Id);
                mail.setWhatId(salary.Id);
                mail.setTreatTargetObjectAsRecipient(true);
                mail.setSaveAsActivity(false);
                emailsToSend.add(mail);
            }
        }
        
        try {
            if (!emailsToSend.isEmpty()) {
                Messaging.sendEmail(emailsToSend, false);
            } 
        } catch (Exception e) {
            logError(e);
        }
    }
    
    global void finish(Database.BatchableContext bc) {}
}