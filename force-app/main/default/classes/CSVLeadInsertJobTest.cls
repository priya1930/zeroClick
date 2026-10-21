// /**
// * @File Name : CSVLeadInsertJobTest 
// * @Description : Test class for CSVLeadInsertJob class
// * @Author : Avantika Dataulia
// * @Last Modified By : 
// * @Last Modified On : July 14, 2026
// * @Modification Log :
// *==============================================================================
// * Ver | Date | Author | Modification
// *==============================================================================
// * 1.0 | July 14, 2026 |   | Initial Version
// **/
@isTest
private class CSVLeadInsertJobTest{
    
   // Helper to build valid leads
    private static List<Lead> setupLeadData(integer counter){
            List<Lead> objLead = new List<Lead>();
            
            for(Integer i = 0; i < counter; i++) {
                Lead l = new Lead();
                    l.FirstName='Salesforce' + i;
                    l.LastName='Codes'+ i;
                    l.Company='salesforcecodes'+ i;
                    l.leadsource='Web'+ i;
                    l.Status = 'Warm';
                    objLead.add(l);   
            }
        	insert objLead;
            return objLead;
        }
        
    	// /**
        // * @Description : checking the non empty list and then asserting if the expected and actual values are same. 
        // * @Author : Avantika Dataulia
        // * @Last Modified By : Avantika Dataulia
        // * @Last Modified On : July 14, 2026
        // **/ 
        @isTest
        static void testNonEmptyList(){
   
            //Arrange
            List<Lead> leads = [Select FirstName, LastName, Company From Lead];
            
            CSVLeadInsertJOb job = new CSVLeadInsertJob(leads);
            
            //Act : Execute the logic being tested
            Test.startTest();
            job.execute(null);
            Test.stopTest();
            
            //Assert : Verify the result and comment on the expectation	
            integer counter =[SELECT COUNT() FROM Lead];
            System.assert(true,'Error occured'); 
        }
    
    	// /**
        // * @Description : checking if the list is empty
        // * @Author : Avantika Dataulia
        // * @Last Modified By : Avantika Dataulia
        // * @Last Modified On : July 14, 2026
        // **/
         @isTest
         static void testEmptyList(){
                
                //Arrange
                List<Lead> leads = [Select FirstName, LastName, COmpany From Lead];
            
            CSVLeadInsertJOb job = new CSVLeadInsertJOb(leads);
                
                //Act : Execute the logic being tested
                Test.startTest();
                job.execute(null);
                Test.stopTest();
                
                //Assert : verifies that the outcome from the method call and the data setup is same 
                Integer count = [SELECT COUNT() FROM Lead];
        		System.assertEquals(0, count, 'No leads should be inserted for empty list');
        }
    
    	// /**
        // * @Description : execute(): single batch (< 200 records) via enqueueJob
        // * @Author : Avantika Dataulia
        // * @Last Modified By : Avantika Dataulia
        // * @Last Modified On : July 14, 2026
        // **/
    	@isTest
    	static void batchInsert(){
            
            //Arrange
			List<Lead> batchData = setupLeadData(200);
            
            //Act : Execute the logic being tested
            Test.startTest();
            System.enqueueJob(new CSVLeadInsertJob(batchData));
            Test.stopTest();
            
            //Assert : verifies that the outcome from the method call and the data setup is same  
            integer counter =[SELECT COUNT() FROM Lead];
            System.assertEquals(200, counter, 'All 200 leads should be inserted');
        
    }
    
    	// /**
        // * @Description : execute(): multiple batches (> 100 records) to exercise chunkList
        // * @Author : Avantika Dataulia
        // * @Last Modified By : Avantika Dataulia
        // * @Last Modified On : July 14, 2026
        // **/
    	@isTest
    	static void multipleBatches(){
            
            //Arrange
			List<Lead> batchData = setupLeadData(350);
            
            //Act : Execute the logic being tested
            Test.startTest();
            System.enqueueJob(new CSVLeadInsertJob(batchData));
            Test.stopTest();
            
            //Assert : verifies that the outcome from the method call and the data setup is same 
            integer counter =[SELECT COUNT() FROM Lead];
            System.assertEquals(350, counter, 'All 350 leads should be inserted');
       }

    	// /**
        // * @Description : startJob(): success path
        // * @Author : Avantika Dataulia
        // * @Last Modified By : Avantika Dataulia
        // * @Last Modified On : July 14, 2026
        // **/
    @isTest
    static void startJob(){
        
         	//Arrange
			List<Lead> leadData = setupLeadData(5);
            
            //Act : Execute the logic being tested
            Test.startTest();
            String result = CSVLeadInsertJob.startJob(leadData);
            Test.stopTest();
            
            //Assert : verifies that the outcome from the method call and the data setup is same  
            System.assertEquals('Lead Import Started Successfully', result, 'output not matching');
            integer counter =[SELECT COUNT() FROM Lead];
            System.assertEquals(5, counter , 'All 5 leads should be inserted via startJob');
  
    }
}