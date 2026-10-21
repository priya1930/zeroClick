// /**
// * @File Name : GenericErrorLogTest
// * @Description : this class test the GenericErrorLog class
// * @Author : Avantika Dataulia
// * @Last Modified By : Avantika Dataulia
// * @Last Modified On : July 14, 2026
// * @Modification Log :
// *==============================================================================
// * Ver | Date | Author | Modification
// *==============================================================================
// * 1.0 | July 14, 2026|   | Initial Version
// **/
@isTest
private class GenericErrorLogTest {
    
    // Helper to create a CSV body with a header row and respective N data rows
    private static List<Lead> setupLeadData(integer counter){
            List<Lead> objLead = new List<Lead>();
            
            for(Integer i = 0; i < counter; i++) {
                Lead l = new Lead();
                    l.FirstName='Salesforce' + i;
                    l.LastName='Codes'+ i;
                   // l.Company='salesforcecodes'+ i;      //mandatory field 
                    l.leadsource='Web'+ i;
                    l.Status = 'Warm';
                    objLead.add(l);   
            }
        	//insert objLead;
            return objLead;
        }
  
    // /**
    // * @Description : The error is generated in the method and then asserting if the expected and actual values are same. 
    // * @Author : Avantika Dataulia
    // * @Last Modified By : Avantika Dataulia
    // * @Last Modified On : July 14, 2026
    // **/    
    @isTest
    static void logExceptionTest(){
    
        //Act
		Test.startTest();
            try{
            List<Lead> newLeads = setupLeadData(2);
                insert newLeads;
                
            }catch(Exception e){
                GenericErrorLog.logException('GenericErrorLogTest','testLogException','High',e ,'logging the error logs ');
            }
        Test.stopTest();
        
        List< Generic_Log__c> errorRecords = [Select Class_Name__c, Class_Method__c, Error_Message__c, Stack_Trace__c, Severity__c, Additional_Information__c from Generic_Log__c ];
        
        //Assert
        system.assertEquals(1, errorRecords.size(),'the expected and actual output should have be same ');
        system.assertEquals('High', errorRecords[0].Severity__c, 'the expected and actual output should have be same');
        system.assertEquals('GenericErrorLogTest', errorRecords[0].Class_Name__c, 'the expected and actual output should have be same');

    }
}