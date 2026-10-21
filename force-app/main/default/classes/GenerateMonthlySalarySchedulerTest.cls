@isTest
private class GenerateMonthlySalarySchedulerTest {

    @testSetup
    static void setupEmailTemplateOnly() {
        // Setup DML only — allowed in @testSetup because it's a separate transaction
        EmailTemplate template = new EmailTemplate(
            Name = 'Salary Info Template',
            DeveloperName = 'Salary_Info',
            FolderId = UserInfo.getUserId(),
            TemplateType = 'custom',
            Subject = 'Salary Info',
            HtmlValue = '<p>Test Salary Info</p>',
            Body = 'Text Body',
            IsActive = true
        );
        insert template;
    }

    @isTest
    static void testExecuteSchedulerDirectly() {
        // Do non-setup DML in a separate test method
        Id employeeRTId = Schema.SObjectType.Contact.getRecordTypeInfosByName().get('Employee').getRecordTypeId();

        Contact emp = new Contact(
            FirstName = 'Test',
            LastName = 'User',
            Email = 'testuser@example.com',
            IsActive__c = true,
            RecordTypeId = employeeRTId,
            Basic__c = 30000,
            HRA__c = 10000,
            DA__c = 5000,
            EPF__c = 2000,
            Medical_Claim__c = 1000
        );
        insert emp;
        
        Salary__c salary = new Salary__c(
            Basic__c = 0,
            Contact__c = emp.Id);
        insert salary;

        Test.startTest();
        new GenerateMonthlySalaryScheduler().execute(new TestSchedulableContextMock());
        Test.stopTest();

        List<Salary__c> salaries = [SELECT Id, Contact__c FROM Salary__c];
        System.assertEquals(1, salaries.size(), 'One salary record should be created by batch job.');
    }

    // Mock SchedulableContext to simulate scheduler execution
    private class TestSchedulableContextMock implements SchedulableContext {
        public String getTriggerId() {
            return UserInfo.getUserId().substring(0, 15); // Safe mock ID
        }
    }
}