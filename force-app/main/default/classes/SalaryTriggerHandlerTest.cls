/**************************************
* @Name              : SalaryTriggerHandlerTest
* @Description       : Test class for SalaryTriggerHandler
* @Author            : Shrawan Kumar
* @Date              : 05-06-2025
***************************************/
@isTest
public class SalaryTriggerHandlerTest {
    
    /**
* Method Name  : testProcessSalaries_AllCases
* Description  : This method covers processSalaries method of SalaryTriggerHandler
*/
    @isTest static void testProcessSalaries_AllCases() {
        
        // Create a test contact to link with Salary__c
        String contactRecordType = Schema.getGlobalDescribe().get('Contact').getDescribe().getRecordTypeInfosByName()
            .get(GlobalConstants.EMPLOYEE_RECORD_TYPE).getRecordTypeId();
        Contact testContact = new Contact(recordTypeId = contactRecordType, LastName = 'Test');
        insert testContact;
        
        // Salaries to cover all branches
        List<Salary__c> salaries = new List<Salary__c>{
            new Salary__c(Basic__c = 0, Contact__c = testContact.Id),
                new Salary__c(Basic__c = 19, Contact__c = testContact.Id),
                new Salary__c(Basic__c = 42, Contact__c = testContact.Id),
                new Salary__c(Basic__c = 345, Contact__c = testContact.Id),
                new Salary__c(Basic__c = 1234, Contact__c = testContact.Id)
                };
                    
        if(!salaries.isEmpty()) {
                insert salaries;
            }
        
        
        List<Salary__c> salaryList = [
            SELECT Id, Name, Gross_Pay__c, Amount_In_Words__c 
            FROM Salary__c 
            WHERE Name IN ('Zero Case', 'Under Twenty', 'Over Twenty', 'Hundreds', 'Thousands')
        ];
        
        Test.startTest();
        SalaryTriggerHandler.processSalaries(salaryList);
        Test.stopTest();
        
        for (Salary__c sal : salaryList) {
            if (sal.Gross_Pay__c == 0) {
                System.assertEquals(null, sal.Amount_In_Words__c, 'Zero Gross Pay should result in null words');
            } else {
                System.assertNotEquals(null, sal.Amount_In_Words__c, sal.Name + ': Amount in words should not be null');
                System.debug(sal.Name + ' (' + sal.Gross_Pay__c + '): ' + sal.Amount_In_Words__c);
            }
        }
    }
}