// /**
// * @File Name : CSVLeadBatchTest
// * @Description :
// * @Author :
// * @Last Modified By : Avantika Dataulia
// * @Last Modified On : July 14, 2026
// * @Modification Log :
// *==============================================================================
// * Ver | Date | Author | Modification
// *==============================================================================
// * 1.0 | July 14, 2026|   | Initial Version
// **/
@isTest
private class CSVLeadBatchTest {
    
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
    // * @Description : The method tests whether the csv is getting inserted, when its getting valid csv i.e. SUCCESS scenario 
    // * @Author : Avantika Dataulia
    // * @Last Modified By : Avantika Dataulia
    // * @Last Modified On : July 14, 2026
    // **/ 
     @isTest
     static void testCSVLeadBatchSuccess() {
        
         //Arrange
        string csv = buildCsv(5);
         
        ContentVersion cv = new ContentVersion(
             Title = 'Test CSV',
             PathOnClient = 'test.csv',
             VersionData = Blob.valueOf(csv)
         	);
			insert cv;
         
        CSVLeadBatch batchInstance = new CSVLeadBatch(cv.Id); 

         //Act
        Test.startTest();
        Database.executeBatch(batchInstance, 200);
        Test.stopTest();

         List<Lead> objLead = [Select FirstName, LastName, Email, Company from Lead];
         
         //Assert
        System.assertEquals(5,objLead.size(), '5 leads would have been inserted ' );
    }
    
    // Helper to create a CSV body with a header row and respective N data rows
    private static String invalidCSVdata(Integer numRows) {
            
            List<String> lines = new List<String>();
            lines.add('FirstName,LastName,Company,Email');
            
            for (Integer i = 0; i < numRows; i++) {
                lines.add('John');
            }
            return String.join(lines, '\n');
    }
    
    // /**
    // * @Description : The method tests whether the csv is not inserted, when its getting invalid csv i.e. FAILURE scenario 
    // * @Author : Avantika Dataulia
    // * @Last Modified By : Avantika Dataulia
    // * @Last Modified On : July 14, 2026
    // **/ 
    @isTest
     static void testCSVLeadBatchFailure() {
        
         //Arrange
        string csv = invalidCSVdata(5);
         
      ContentVersion cv = new ContentVersion(
             Title = 'Test CSV',
             PathOnClient = 'test.csv',
             VersionData = Blob.valueOf(csv)
         	);
			insert cv;  
         
        CSVLeadBatch batchInstance = new CSVLeadBatch(cv.Id); 

         //Act
        Test.startTest();
        Database.executeBatch(batchInstance, 200);
        Test.stopTest();

         List<Lead> objLead = [Select FirstName, LastName, Email, Company from Lead];
        
         //Assert
        System.assertNotEquals(5,objLead.size(), 'The expected and actual values should not match, because of batch failure');
    }    
}