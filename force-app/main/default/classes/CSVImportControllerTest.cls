// /**
// * @File Name : CSVImportControllerTest
// * @Description : Test class for CSVImportController class
// * @Author : Avantika Dataulia
// * @Last Modified By : Avantika Dataulia
// * @Last Modified On : July 14, 2026
// * @Modification Log :
// *==============================================================================
// * Ver | Date | Author | Modification
// *==============================================================================
// * 1.0 | July 14, 2026 |   | Initial Version
// **/
@isTest
private class CSVImportControllerTest {
    private static void allowImportForTest() {
        CSVImportController.bypassImportPermissionCheckForTest = true;
    }
 
    // Helper to create a CSV body with a header row and respective N data rows
    	private static String buildCsv(Integer numDataRows) {
            List<String> lines = new List<String>();
            lines.add('FirstName,LastName,Company,Email');
            for (Integer i = 0; i < numDataRows; i++) {
                lines.add('First' + i + ',Last' + i + ',Company' + i + ',user' + i + '@example.com' );
            }
            return String.join(lines, '\n');
    }
 
    // /**
    // * @Description : test method to test if the CSV is updated 
    // **/
    @isTest
    static void testImportCSV_Success() {
        allowImportForTest();
        
        //Arrange
        String csv = buildCsv(2);
 
        //Act : Execute the logic being tested
        Test.startTest();
        Id jobId = CSVImportController.importCSV(csv);
        Test.stopTest();
 
        //Assert : Verifies that the outcome from the method call and datasetup should not match. 
        System.assertNotEquals(null, jobId, 'A batch job Id should be returned on success.');
    }
 
    // /**
    // * @Description : test method to test the Success scenario With the header only
    // **/
    @isTest
    static void testImportCSV_SuccessWithOnlyHeaderRow() {
       allowImportForTest();
      
       //Arrange
        String csv = 'FirstName,LastName,Company,Email';
 
        //Act : Execute the logic being tested
        Test.startTest();
        Id jobId = CSVImportController.importCSV(csv);
        Test.stopTest();
 
        //Assert : Verifies that the outcome from the method call and datasetup should not match. 
        System.assertNotEquals(null, jobId, 'A batch job Id should be returned even with zero data rows.');
    }

    // /**
    // * @Description : test method to test the blank csv
    // **/
    @isTest
    static void testImportCSV_BlankCSV_ThrowsException() {
        allowImportForTest();
        Boolean exceptionThrown = false;
        try {
            CSVImportController.importCSV('');
        } catch (AuraHandledException ex) {
            exceptionThrown = true;
        }
        
        //Assert : verifies that exceptionThrown holds true else give error 
        System.assert(exceptionThrown, 'Expected AuraHandledException for blank CSV.');
    }
    
    // /**
    // * @Description : test method to test the csv that is null.
    // * @Author : Avantika Dataulia
    // * @Last Modified By : Avantika Dataulia
    // * @Last Modified On : July 14, 2026
    // **/
    @isTest
    static void testImportCSV_NullCSV_ThrowsException() {
        allowImportForTest();
        Boolean exceptionThrown = false;
        try {
            CSVImportController.importCSV(null);
        } catch (AuraHandledException ex) {
            exceptionThrown = true;
        }
        
        //Assert : verifies that exceptionThrown holds true else give error 
        System.assert(exceptionThrown, 'Expected AuraHandledException for null CSV.');
    }
 
    // /**
    // * @Description : test method to test the csv that is '   \n   \n  ', having white spaces in it.
    // **/
    @isTest
    static void testImportCSV_WhitespaceOnlyCSV_ThrowsException() {
        allowImportForTest();
        Boolean exceptionThrown = false;
        try {
            CSVImportController.importCSV('   \n   \n  ');
        } catch (AuraHandledException ex) {
            exceptionThrown = true;
        }
        
        //Assert : verifies that exceptionThrown holds true else give error 
        System.assert(exceptionThrown, 'Expected AuraHandledException for whitespace-only CSV.');
    }
 
    // /**
    // * @Description : test method to test the csv that has 50,001 data rows exceeds the 50,000 row limit
    // **/
    @isTest
    static void testImportCSV_ExceedsMaxRows_ThrowsException() {
        allowImportForTest();
    
        //Arrange
        String csv = buildCsv(50001);
 
        Boolean exceptionThrown = false;
        try {
            CSVImportController.importCSV(csv);
        } catch (AuraHandledException ex) {
            exceptionThrown = true;
        }
        
   		//Assert : verifies that exceptionThrown holds true else give error 
        System.assert(exceptionThrown, 'Expected AuraHandledException when row count exceeds 50,000.');
    }
    
    // /**
    // * @Description : test method to test the batch status and if returning the correct job.
    // **/
    @isTest
    static void testGetBatchStatusReturnsCorrectJob() {
        allowImportForTest();
        
        //Arrange
        String csv = buildCsv(1);
 
        //Act : Execute the logic being tested
        Test.startTest();
        Id jobId = CSVImportController.importCSV(csv);
        Test.stopTest();
 
        //Assert : AssertNotEquals verifies that  outcome from the method call and datasetup should not match. 
        //Assert : AssertEquals verifies that the outcome from the method call and datasetup should match.
        AsyncApexJob job = CSVImportController.getBatchStatus(jobId);
        System.assertNotEquals(null, job, 'AsyncApexJob record should be returned.');
        System.assertEquals(jobId, job.Id, 'Returned job Id should match the requested job Id.');
    }
 
    // /**
    // * @Description : test method to test the batch status and if returning atleast one job.
    // **/
    @isTest
    static void testGetApexJobData_ReturnsJobs() {
        allowImportForTest();
        
        //Arrange
        String csv = buildCsv(1);
 
        //Act : Execute the logic being tested
        Test.startTest();
        CSVImportController.importCSV(csv);
        Test.stopTest();
 
        //Assert : verifies that !jobs.isEmpty() holds true else give error 'At least one AsyncApexJob should be returned for CSVLeadBatch.'
        List<AsyncApexJob> jobs = CSVImportController.getApexJobData();
        System.assert(!jobs.isEmpty(), 'At least one AsyncApexJob should be returned for CSVLeadBatch.');
    }
}