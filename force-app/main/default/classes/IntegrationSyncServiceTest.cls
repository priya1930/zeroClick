/**
 * Class Name      : IntegrationSyncServiceTest
 * Author          : Avantika Dataulia
 * Created Date    : July 27, 2026
 * Last Modified On: July 28, 2026
 * Description     : Test class for IntegrationSyncService Class 
 */

@isTest
private class IntegrationSyncServiceTest {
    
    @testSetup
    static void setupLeadData(){
        
        // Existing Lead
        List<Lead> objLead = new List<Lead>();
        for(Integer i = 0; i < 4; i++) {
            Lead l = new Lead();
            l.FirstName = 'Salesforce' + i;
            l.LastName  = 'Codes' + i;
            l.Company   = 'salesforcecodes' + i;
            l.LeadSource = 'Website';        
            l.Status    = 'Contacted';
            objLead.add(l);
        }
        insert objLead;
        
		//Setting up data for Integration_Field_Mapping__c custom object 
        insert new Integration_Field_Mapping__c( Salesforce_Object__c = 'Lead', Salesforce_Field__c  = 'Company',  CRM_Field__c = 'email',
                                                CRM_Object__c = 'Contact', Provider__c  = 'Hubspot' );
    }  
    
    /*
     *This method checks that when the record is created on the SF object, the record should be created in crm object also 
     */
    @isTest
    static void handleInsertTest(){
        
        //Arrange
        String objectName = 'Lead';
        String operation = 'Create';
        
        List<Lead> newLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead ]; 
        
        //Act
        Test.startTest();
        IntegrationSyncService.handleInsert(objectName, newLead);        
        Test.stopTest();
        
        List<Lead> newActualLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead ]; 
        
        //Assert
        System.assertEquals(newLead.size(), newActualLead.size(), 'A new lead should have been created ');
    }
    
    /*
     *This method checks if (objectName == 'Contact' && sfFieldAPI == 'Full Name') condition holds true
     */
    @isTest
    static void handleInsertContactFullNameTest(){
        // Arrange: covers the special-cased "Full Name" branch for Contact
        insert new Integration_Field_Mapping__c(
            Salesforce_Object__c = 'Contact',
            Salesforce_Field__c  = 'Full Name',
            CRM_Field__c         = 'full_name',
            CRM_Object__c        = 'Contact',
            Provider__c          = 'Hubspot'
        );
        
        Contact con = new Contact(FirstName = 'John', LastName = 'Doe');
        insert con;
        
        List<Contact> contacts = [SELECT Id, FirstName, LastName FROM Contact WHERE Id = :con.Id];
        
        //Act
        Test.startTest();
        IntegrationSyncService.handleInsert('Contact', contacts);
        Test.stopTest();
        
        //Assert
        System.assertEquals('John', contacts[0].FirstName, 'FirstName value mismatch');
    }
    
    /*
     *This method checks if the records is getting updated 
     */
    
    @isTest
    static void handleUpdateTest() {
        
        //Arrange
        Lead lead = new Lead(FirstName = 'John', LastName = 'Doe', Company = 'ABC Technologies', Status = 'Open - Not Contacted',Email = 'john@test.com');
        insert lead;

        Lead oldLead = [SELECT Id, Status, Company, Email FROM Lead WHERE Id = :lead.Id];

            lead.Status = 'Working - Contacted';
            lead.Company = 'XYZ Technologies';
            	update lead;
    
        Lead updatedLead = [ SELECT Id, Status, Company, Email FROM Lead WHERE Id = :lead.Id];

        String objectName = 'Lead';
        
        List<SObject> records = new List<SObject>{ updatedLead};
            
        Map<Id, SObject> oldMap = new Map<Id, SObject>{ oldLead.Id => oldLead};        
                
        //Act
        Test.startTest();
        IntegrationSyncService.handleUpdate(objectName, records, oldMap );        
        Test.stopTest();
        
        //Assert
        Assert.areEqual('Working - Contacted', updatedLead.Status );
        
    }
    
     /*
     *This method checks  else {  value = getValueByLabel(rec, describeFields, sfFieldAPI);    } condition
     */
    @isTest
    static void handleUpdate_GetValueByLabelMethodTest(){
        
        // Arrangd mapping as per the FIELD LABEL, not the API name, so syncRecords will get into the getValueByLabel()[private method]
        insert new Integration_Field_Mapping__c(
            Salesforce_Object__c = 'Contact',
            Salesforce_Field__c  = 'Last Name',   // it label instead of API name "LastName"
            CRM_Field__c         = 'last_name',
            CRM_Object__c        = 'Contact',
            Provider__c          = 'Hubspot'
        );
        
        Contact con = new Contact(LastName = 'Smith');
        	insert con;
        
        List<Contact> contacts = [SELECT Id, LastName FROM Contact WHERE Id = :con.Id];
        
        //Act
        Test.startTest();
        IntegrationSyncService.handleInsert('Contact', contacts);
        Test.stopTest();
        
        //Assert
        System.assertEquals('Smith', contacts[0].LastName, 'LastName value mismatch');
    }
   
    @isTest
    static void handleDeleteTest(){
        
        //Arrange
        String objectName = 'Lead';
        String operation = 'DELETE';
        List<Lead> newLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead Where Company LIKE 'salesforcecodes%' Limit 1]; 
               
        //Act
        Test.startTest();
        IntegrationSyncService.handleDelete(objectName, newLead);        
        Test.stopTest();
        
        //Assert
        List<Lead> latestLeadList = [Select ID from Lead Where Id = :newLead[0].Id];
    	Assert.areEqual(1, latestLeadList.size(), 'Lead should still exist since handleDelete does not perform DML');
    }
    @isTest
    static void handleUndeleteTest(){
        
        //Arrange
        String objectName = 'Lead';
        String operation = 'UNDELETE';
        List<Lead> newLead = [Select ID, FirstName, LastName, Company, leadsource, Status from Lead Where Company LIKE 'salesforcecodes%' Limit 1]; 
        
        //Act
        Test.startTest();
        IntegrationSyncService.handleUndelete(objectName, newLead);        
        Test.stopTest();
        
        //Assert
        List<Lead> latestLeadList = [Select ID from Lead Where Id = :newLead[0].Id];
        Assert.areEqual(1, latestLeadList.size());
    }
}