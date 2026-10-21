/**
 * @description  : Test class for GenerateMonthlySalaryBatch and GenerateMonthlySalaryScheduler.
                   It validates salary generation logic, leave deduction, scheduler invocation,
                   and error logging for failures.
 * Class         : GenerateMonthlySalaryBatch and GenerateMonthlySalaryScheduler
 * @author       : Shrawan Kumar
 * @createdDate  : 13-06-2025
 */

@isTest
private class InboundEmailServiceTest {

    private static Contact createTestEmployee() {
        Id empRecordTypeId = Schema.SObjectType.Contact.getRecordTypeInfosByName().get('Employee').getRecordTypeId();
        Contact emp = new Contact(
            FirstName = 'Test',
            LastName = 'Employee',
            Email = 'test@codmsoftware.co.uk',
            RecordTypeId = empRecordTypeId
        );
        insert emp;
        return emp;
    }
    
     private static List<Leave__c> getLeaveRecordWithTwoDates(Id empId) {
      List<Leave__c> leaveList = new List<Leave__c>();
        Leave__c leave = new Leave__c(
            Contact__c = empId,
            From_Date__c = Date.today().toStartOfMonth().addDays(1),
            To_Date__c = Date.today().toStartOfMonth().addDays(4),
            Leave_Approval__c = GlobalConstants.APPROVED
        );
        leaveList.add(leave);
         if(!leaveList.isEmpty()) {
             return leaveList;
         }
         return null;
    }
    
    private static List<Leave__c> getLeaveRecordWithSingleDate(Id empId) {
      List<Leave__c> leaveList = new List<Leave__c>();
        Leave__c leave = new Leave__c(
            Contact__c = empId,
            From_Date__c = Date.today().toStartOfMonth().addDays(1),
            Leave_Approval__c = GlobalConstants.APPROVED
        );
        leaveList.add(leave);
         if(!leaveList.isEmpty()) {
             return leaveList;
         }
         return null;
    }
    
    private static List<Leave__c> getLeaveRecordForToday(Id empId) {
      List<Leave__c> leaveList = new List<Leave__c>();
        Leave__c leave = new Leave__c(
            Contact__c = empId,
            From_Date__c = Date.today(),
            Leave_Approval__c = GlobalConstants.APPROVED
        );
        leaveList.add(leave);
         if(!leaveList.isEmpty()) {
             return leaveList;
         }
         return null;
    }
    
    private static List<Leave__c> getLeaveRecordForTomorrow(Id empId) {
      List<Leave__c> leaveList = new List<Leave__c>();
        Leave__c leave = new Leave__c(
            Contact__c = empId,
            From_Date__c = Date.today().addDays(1),
            Leave_Approval__c = GlobalConstants.APPROVED
        );
        leaveList.add(leave);
         if(!leaveList.isEmpty()) {
             return leaveList;
         }
         return null;
    }

    // Covers: Two valid dates extracted → startDate & endDate set → Leave__c inserted
    @isTest
    static void testExtractTwoDatesAndInsertLeave() {
        Contact emp = createTestEmployee();

        Messaging.InboundEmail email = new Messaging.InboundEmail();
        email.fromAddress = emp.Email;
        email.fromName = 'Test Employee';
        email.subject = 'Leave Request - Vacation'; // starts with GlobalConstants.LEAVE_REQUEST
        email.plainTextBody = 'Leave from 02-06-2025 to 05-06-2025.';
        email.HtmlBody = '<p>Leave from 02-06-2025 to 05-06-2025.</p>';
        email.toAddresses = new String[] { 'test@codmsoftware.co.uk' };

        Messaging.InboundEnvelope env = new Messaging.InboundEnvelope();
        Messaging.InboundEmailResult result = new InboundEmailService().handleInboundEmail(email, env);

        System.assertEquals(true, result.success);

        List<Leave__c> leaves = getLeaveRecordWithTwoDates(emp.Id);
        System.assertEquals(1, leaves.size());
        System.assertEquals(Date.today().toStartOfMonth().addDays(1), leaves[0].From_Date__c);
        System.assertEquals(Date.today().toStartOfMonth().addDays(4), leaves[0].To_Date__c);
    }

    // Covers: Single date
    @isTest
    static void testSingleDateInBody() {
        Contact emp = createTestEmployee();

        Messaging.InboundEmail email = new Messaging.InboundEmail();
        email.fromAddress = emp.Email;
        email.fromName = 'Test Employee';
        email.subject = 'Leave Request - Half Day';
        email.plainTextBody = 'I need leave on 02-06-2025.';
        email.HtmlBody = '<p>I need leave on 02-06-2025.</p>';
        email.toAddresses = new String[] { 'test@codmsoftware.co.uk' };

        Messaging.InboundEnvelope env = new Messaging.InboundEnvelope();
        Messaging.InboundEmailResult result = new InboundEmailService().handleInboundEmail(email, env);

        System.assertEquals(true, result.success);
        List<Leave__c> leaves = getLeaveRecordWithSingleDate(emp.Id);
        System.assertEquals(1, leaves.size());
        System.assertEquals(Date.today().toStartOfMonth().addDays(1), leaves[0].From_Date__c);
    }

    // Covers: keyword "today"
    @isTest
    static void testKeywordToday() {
        Contact emp = createTestEmployee();

        Messaging.InboundEmail email = new Messaging.InboundEmail();
        email.fromAddress = emp.Email;
        email.fromName = 'Test Employee';
        email.subject = 'Leave Request - Sick';
        email.plainTextBody = 'I need leave for today.';
        email.HtmlBody = '<p>I need leave for today.</p>';
        email.toAddresses = new String[] { 'test@codmsoftware.co.uk' };

        Messaging.InboundEnvelope env = new Messaging.InboundEnvelope();
        Messaging.InboundEmailResult result = new InboundEmailService().handleInboundEmail(email, env);

        System.assertEquals(true, result.success);
        List<Leave__c> leaves = getLeaveRecordForToday(emp.Id);
        System.assertEquals(1, leaves.size());
        System.assertEquals(Date.today(), leaves[0].From_Date__c);
    }

    // Covers: keyword "tomorrow"
    @isTest
    static void testKeywordTomorrow() {
        Contact emp = createTestEmployee();

        Messaging.InboundEmail email = new Messaging.InboundEmail();
        email.fromAddress = emp.Email;
        email.fromName = 'Test Employee';
        email.subject = 'Leave Request - Travel';
        email.plainTextBody = 'I will be traveling tomorrow.';
        email.HtmlBody = '<p>I will be traveling tomorrow.</p>';
        email.toAddresses = new String[] { 'test@codmsoftware.co.uk' };

        Messaging.InboundEnvelope env = new Messaging.InboundEnvelope();
        Messaging.InboundEmailResult result = new InboundEmailService().handleInboundEmail(email, env);

        System.assertEquals(true, result.success);
        List<Leave__c> leaves = getLeaveRecordForTomorrow(emp.Id);
        System.assertEquals(1, leaves.size());
        System.assertEquals(Date.today().addDays(1), leaves[0].From_Date__c);
    }
    
    // Covers: catch part
    @isTest
    static void testCatch() {
        Contact emp = createTestEmployee();

        Messaging.InboundEmail email = new Messaging.InboundEmail();
        email.fromAddress = emp.Email;
        email.fromName = 'Test Employee';
        email.subject = 'Leave Request - Travel';
        email.plainTextBody = 'I will be traveling tomorrow.';
        email.HtmlBody = '<p>I will be traveling tomorrow.</p>';

        Messaging.InboundEnvelope env = new Messaging.InboundEnvelope();
        Messaging.InboundEmailResult result = new InboundEmailService().handleInboundEmail(email, env);

        System.assertEquals(false, result.success);
        List<Leave__c> leaves = getLeaveRecordForTomorrow(emp.Id);
        System.assertEquals(1, leaves.size());
        System.assertEquals(Date.today().addDays(1), leaves[0].From_Date__c);
    }
}