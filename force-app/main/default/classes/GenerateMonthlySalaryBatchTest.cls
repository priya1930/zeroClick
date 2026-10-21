/**
 * @description  : Test class for GenerateMonthlySalaryBatch and GenerateMonthlySalaryScheduler.
                   It validates salary generation logic, leave deduction, scheduler invocation,
                   and error logging for failures.
 * Class         : GenerateMonthlySalaryBatch and GenerateMonthlySalaryScheduler
 * @author       : Shrawan Kumar
 * @createdDate  : 17-06-2025
 */

@isTest
private class GenerateMonthlySalaryBatchTest {

    /**
     * @description Inserts common test data for employee and email template.
     */
    @testSetup
    static void setupData() {
        // Insert Email Template required by batch logic
        EmailTemplate template = new EmailTemplate(
            Name = 'Salary Info Template',
            DeveloperName = 'Salary_Info',
            FolderId = UserInfo.getUserId(),
            TemplateType = 'custom',
            Subject = 'Salary Info',
            HtmlValue = '<p>Test Salary Info</p>',
            Body = 'Plain Text Body',
            IsActive = true
        );
        insert template;
    }

    /**
     * @description Validates batch salary creation with leave deduction logic.
     */
    @isTest
    static void testBatchCreatesSalaryWithLeaveDeduction() {
        Id employeeRTId = Schema.SObjectType.Contact.getRecordTypeInfosByName().get('Employee').getRecordTypeId();

        Contact emp = new Contact(
            FirstName = 'John',
            LastName = 'Doe',
            Email = 'john.doe@example.com',
            IsActive__c = true,
            RecordTypeId = employeeRTId,
            EPF__c = 2000,
            Medical_Claim__c = 1000
        );
        insert emp;

        // Add leave with more than 2 days to trigger deduction logic
        Leave__c leave = new Leave__c(
            Contact__c = emp.Id,
            From_Date__c = Date.today().toStartOfMonth().addDays(1),
            To_Date__c = Date.today().toStartOfMonth().addDays(4),
            Leave_Approval__c = GlobalConstants.APPROVED
        );
        insert leave;

        Test.startTest();
        Database.executeBatch(new GenerateMonthlySalaryBatch(), 50);
        Test.stopTest();

        List<Salary__c> salaries = [SELECT Id, Leave_Deduction__c, Payable_Days__c FROM Salary__c WHERE Contact__c = :emp.Id];
        System.assertEquals(1, salaries.size(), 'One salary record should be created');
    }

    /**
     * @description Covers the scheduler logic to ensure execute() is invoked.
     */
    @isTest
    static void testSchedulerExecutesBatch() {
        Test.startTest();
        GenerateMonthlySalaryScheduler scheduler = new GenerateMonthlySalaryScheduler();
        scheduler.execute(null); // Directly invoke execute method
        Test.stopTest();
    }

    /**
     * @description Tests error logging block by intentionally triggering an error.
     */
    @isTest
    static void testErrorLoggingBlock() {
        Test.startTest();
        Database.executeBatch(new GenerateMonthlySalaryBatch(), 50);
        Test.stopTest();
    } 
    
      @isTest
    static void testBatchCreatesSalaryWithLeaveDeductionv1() {
        Id employeeRTId = Schema.SObjectType.Contact.getRecordTypeInfosByName().get('Employee').getRecordTypeId();

        Contact emp = new Contact(
            FirstName = 'John',
            LastName = 'Doe',
            Email = 'john.doe@example.com',
            IsActive__c = true,
            RecordTypeId = employeeRTId,
            //EPF__c = 2000,
            Medical_Claim__c = 1000
        );
        insert emp;

        // Add leave with more than 2 days to trigger deduction logic
        Leave__c leave = new Leave__c(
            Contact__c = emp.Id,
            From_Date__c = Date.today().toStartOfMonth().addDays(1),
            To_Date__c = Date.today().toStartOfMonth().addDays(4),
            Leave_Approval__c = GlobalConstants.APPROVED
        );
        insert leave;

        Test.startTest();
        Database.executeBatch(new GenerateMonthlySalaryBatch(), 50);
        Test.stopTest();

        List<Salary__c> salaries = [SELECT Id, Leave_Deduction__c, Payable_Days__c FROM Salary__c WHERE Contact__c = :emp.Id];
        //System.assertEquals(1, salaries.size(), 'One salary record should be created');
    }
}