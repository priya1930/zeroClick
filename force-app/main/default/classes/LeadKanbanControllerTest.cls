@isTest
private class LeadKanbanControllerTest {
    
    @testSetup
    static void testData(){
        List<Lead> objLead = new List<Lead>();
        
        for(Integer i = 1; i <= 3; i++) {
            Lead l = new Lead();
            l.FirstName='Salesforce' + i;
            l.LastName='Codes'+ i;
            l.Company='salesforcecodes'+ i;
            l.leadsource='Web'+ i;
            l.Lead_Category__c = 'Warm';
            l.Status = 'New';
            l.email = 'abc@gmail.com';
            objLead.add(l);   
        }
        insert objLead;
    }
    
    @isTest
    static void testGetLeadsByStatus_DateFilter_THIS_WEEK(){
        
        //Arrange
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'THIS_WEEK';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'THIS_WEEK', null, null);
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    
    @isTest
    static void testGetLeadsByStatus_DateFilter_THIS_MONTH(){
        
        //Arrange
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'THIS_MONTH';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'THIS_MONTH', null, null);
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    
    @isTest
    static void testGetLeadsByStatus_DateFilter_THIS_YEAR(){
        
        //Arrange
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'THIS_YEAR';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'THIS_YEAR', null, null);
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    @isTest
    static void testGetLeadsByStatus_DateFilter_LAST_WEEK(){
        
        //Arrange
        
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'LAST_WEEK';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'LAST_WEEK', null, null);
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    @isTest
    static void testGetLeadsByStatus_DateFilter_LAST_MONTH(){
        
        //Arrange
        
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'LAST_MONTH';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'LAST_MONTH', null, null);
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    @isTest
    static void testGetLeadsByStatus_DateFilter_LAST_YEAR(){
        
        //Arrange
        
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'LAST_YEAR';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'LAST_YEAR', null, null);
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    @isTest
    static void testGetLeadsByStatus_DateFilter_CUSTOM(){
        
        //Arrange
        
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'CUSTOM';
        Date fromDate =  Date.today().addDays(-13);
        Date toDate = Date.today();
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'CUSTOM', Date.today().addDays(-13), Date.today());
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'Resultant map can not be null even if there are no matches.');
    }
    @isTest
    static void testGetLeadsByStatus_Negative(){
        
        //Arrange
        
        String searchKey = 'Salesforce1' ;
        String dateFilter = 'CUSTOM';
        Date fromDate =  Date.today();
        Date toDate = Date.today().addDays(-13);
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus('Salesforce1', 'CUSTOM', Date.today(), Date.today().addDays(-13));
        Test.stopTest();
        
        //Assert  
        System.assert( objMap != null, 'fromDate can not be > to date');
    }
    
    
    @isTest
    static void testgetLeadsByStatus_BlankString(){
        
        //Arrange
        String searchKey = '';
        String dateFilter = '';
        Date fromDate =  null;
        Date toDate = null;
        
        //Act
        Test.startTest();
        Map<String, List<Lead>> objMap = LeadKanbanController.getLeadsByStatus(searchKey, dateFilter, fromDate, toDate );
        Test.stopTest();
        
        //Assert
        System.assert(objMap != null, 'Sorry, No matching searches found!' );
    }
    @isTest
    static void testUpdateLeadStatus(){
        
        //Arrange
        List<Lead> objLead = [ SELECT Id, Status FROM Lead];
        String newStatus = 'Contacted';
        
        //Act
        Test.startTest();
        LeadKanbanController.updateLeadStatus(objLead[1].Id, 'Contacted' );
        Test.stopTest();
        
        Lead updatedLead = [ SELECT Id, Status FROM Lead Where Id =: objLead[1].Id ];
        
        //Assert
        System.assertEquals('Contacted', updatedLead.Status , 'Sorry, No matching searches found!' );
    }
    
    @isTest
    static void testUpdateLeadStatus_NegativeScenario(){
        
        //Arrange
        List<Lead> objLead = [ SELECT Id, Status FROM Lead];
        String newStatus = 'New';
        
        //Act
        Test.startTest();
        LeadKanbanController.updateLeadStatus(objLead[1].Id, 'Contacted' );
        Test.stopTest();
        
        Lead updatedLead = [ SELECT Id, Status FROM Lead Where Id =: objLead[1].Id ];
        
        //Assert
        System.assertNotEquals(objLead[0].status, updatedLead.Status , 'Sorry, No matching searches found!' );
    }
    @isTest
    static void testUpdateLeadStatus_ExceptionScenario(){
        
        //Arrange
        Lead l = [SELECT Id,Status FROM Lead LIMIT 1];
        Id deletedLeadId = l.Id;
        delete l;
        
        //Act
        Test.startTest();
        LeadKanbanController.updateLeadStatus(deletedLeadId, 'Working - Contacted' );
        Test.stopTest();
      
        List<Generic_Log__c> logs = [SELECT Id FROM Generic_Log__c ];
        
        //Assert
        System.assertEquals(1, logs.size(), 'Expected one error log record to be created');
    }
}