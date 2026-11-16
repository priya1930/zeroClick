/**
 * Class Name      : ZeroClickCrmIntegrationHandlerTest
 * Author          : Avantika Dataulia
 * Created Date    : July 23, 2026
 * Last Modified On: July 27, 2026
 * Description     : Test class for ZeroClickCrmIntegrationHandler and CrmMetadataSyncService.
 */

@isTest
private class ZeroClickCrmIntegrationHandlerTest{

        /**
         * creating test data by calling data factory class having custom setting i.e.Integration_Status__c
         */

        @testSetup()
        static void setupTestData(){
            
            TestDataFactory.setupCustomSettingTestData1();      // inserts 'hubspot'
            TestDataFactory.setupCustomSettingTestData2();		// inserts 'monday'
            TestDataFactory.setupCustomSettingTestData3();      // inserts 'zoho'
            // Tokens are read only from CRM_OAuth_Token__c (OAuthTokenService); store them here so
            // these tests do not depend on which version of TestDataFactory the org has.
            OAuthTokenService.saveTokens('hubspot', 'asdfghjkl', 'refresh-asdfghjkl');
            OAuthTokenService.saveTokens('monday', 'qwertyuiop', null);
            OAuthTokenService.saveTokens('zoho', 'zxcvbnm', null);
            OAuthTokenService.saveTokens('unknown_crm', 'randomwords', null);
            //Integration_Status__c cs = new Integration_Status__c(Name ='hubspot', Is_Connected__c =true, Access_Token__c='asdfghjkl');
            //insert cs;  
        }
    
        /**
         * Helper method to dynamically generate MappingWrapper data
         */
        private static List<ZeroClickCrmIntegrationHandler.MappingWrapper> WrapperUsage(Integer count ) {
            List<ZeroClickCrmIntegrationHandler.MappingWrapper> listWrapper = new List<ZeroClickCrmIntegrationHandler.MappingWrapper>();
            
            for (Integer i = 0; i < count; i++){
                // 1. Creating an instance of the inner wrapper class
                ZeroClickCrmIntegrationHandler.MappingWrapper wrapper = new ZeroClickCrmIntegrationHandler.MappingWrapper();
                 // 2. Set the properties
                    wrapper.sfField = 'Billing_Street_' + i;
                    wrapper.crmField ='Street_Address_' + i;
                		listWrapper.add(wrapper);
            }
            return listWrapper;
        }
                
         /**
         * Helper method to insert real records into the database 
         */
       private static void createDatabaseMappings(String provider, String sfObj, String crmObj, Integer count) {
        List<Integration_Field_Mapping__c> recordsToInsert = new List<Integration_Field_Mapping__c>();
        
        for (Integer i = 0; i < count; i++) {
            recordsToInsert.add(new Integration_Field_Mapping__c(
                Provider__c = provider,
                Salesforce_Object__c = sfObj,
                CRM_Object__c = crmObj,
                Salesforce_Field__c = 'Billing_Street_' + i,
                CRM_Field__c = 'Street_Address_' + i
            ));
        }
        
        insert recordsToInsert;
    }
    
         /**
         * 
         */
        @isTest
        static void testGetAllowedObjects(){
            
            //Arrange
            String crmType = 'Zoho';
            
            //Act
            Test.startTest();
            List<String> s = ZeroClickCrmIntegrationHandler.getAllowedObjects(crmType);
            Test.stopTest();
            
            //Assert
            System.assert(s!=null, 'By providing the CRMtype, there should be some allowed objects in the string');
            
        }
    
    	 /**
         * 
         */
        @isTest
        static void testGetSalesforceFields(){
            
            //Arrange
            //Salesforce Object - lead/contact  Refer UI -> field Mapping
            String objApi = 'Contact';
            
            //Act
            Test.startTest();
            List<String> s = ZeroClickCrmIntegrationHandler.getSalesforceFields(objApi);
            Test.stopTest();
            
            //Assert
            System.assert(s!=null, 'By providing the CRMtype, there should be some allowed objects in the string');         
        }
    
    	 /**
         * 
         */
        @isTest
        static void testGetCrmFieldsScenario1(){
            
            //Arrange
            //Salesforce Object - lead/contact  Refer UI -> field Mapping
            //String provider = 'monday'; 
            String objectName = 'contact';
            
            Integration_Status__c customSettingRecord = Integration_Status__c.getInstance('hubspot'); 
            System.debug('customSettingRecord::49' + customSettingRecord);
            
            // Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
            Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator());   
                    
            //Act
            Test.startTest();
            List<String> stringElements = ZeroClickCrmIntegrationHandler.getCrmFields(customSettingRecord.Name, objectName);
            List<String> output = CrmMetadataSyncService.fetchCrmFields(customSettingRecord.Name, objectName);
            Test.stopTest();
            
            //Assert
            System.assert(stringElements!=null, 'By providing the CRMtype, The returned list should not be null.');
            Assert.isFalse(stringElements.isEmpty(), 'The returned list should contain Salesforce fields.');
           	System.debug('ZeroClickCrmIntegrationHandlerTest::65::' + stringElements);
            Assert.isTrue(stringElements.contains('Street Address'), 'The list must include the Street Address field.');
            
            Assert.isNotNull(output, 'The fetchCrmFields of CrmMetadataSyncService class should return a string' );
            Assert.isFalse(output.isEmpty(), 'The returned list should contain Salesforce fields.');
           //Assert.areEqual('(Street Address)', output.[0], 'The fetchCrmFields of CrmMetadataSyncService class should return string, Street Address' );
            System.debug('debug line ::113:: '+ output);
        }  
        
    	 /**
         * 
         */
        @isTest
        static void testGetCrmFieldsScenario2(){
            
           //Arrange
           //Salesforce Object - lead/contact  Refer UI -> field Mapping
           // String provider = 'monday'; 
            String objectName = 'contact';
            
            Integration_Status__c customSettingRecordObj = Integration_Status__c.getInstance('monday'); 
            System.debug('customSettingRecord::49' + customSettingRecordObj);
            
           // Integration_Status__c customSettingRecordObj = Integration_Status__c.getInstance('monday'); 
          //  System.debug('customSettingRecord::49.1' + customSettingRecordObj);
            
            // Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
            Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator());   
                    
            //Act
            Test.startTest();
            List<String> stringElements = ZeroClickCrmIntegrationHandler.getCrmFields(customSettingRecordObj.Name, objectName);
            System.debug('debug line ::157:: '+ customSettingRecordObj.Name +':::objectName:::'+objectName);
            List<String> output = CrmMetadataSyncService.fetchCrmFields(customSettingRecordObj.Name, objectName);
            Test.stopTest();
            
            //Assert
            System.assert(stringElements!=null, 'By providing the CRMtype, The returned list should not be null.');
            Assert.isFalse(stringElements.isEmpty(), 'The returned list should contain Salesforce fields.');
            System.debug('ZeroClickCrmIntegrationHandlerTest::65::' + stringElements);
            Assert.isTrue(stringElements.contains('Street Address'), 'The list must include the Street Address field.');
            
            Assert.isNotNull(output, 'The fetchCrmFields of CrmMetadataSyncService class should return a string' );
            Assert.isFalse(output.isEmpty(), 'The returned list should contain Salesforce fields.');
            //Assert.areEqual('(Street Address)', output.[0], 'The fetchCrmFields of CrmMetadataSyncService class should return string, Street Address' );
            System.debug('debug line ::113:: '+ output);
        }  

        @isTest
        static void testGetCrmFieldsScenario3(){
            
           //Arrange
           //Salesforce Object - lead/contact  Refer UI -> field Mapping
           // String provider = 'monday'; 
            String objectName = 'contact';
            
            Integration_Status__c customSettingRecordObj = Integration_Status__c.getInstance('zoho'); 
            System.debug('customSettingRecord::49' + customSettingRecordObj);
            
           // Integration_Status__c customSettingRecordObj = Integration_Status__c.getInstance('monday'); 
          //  System.debug('customSettingRecord::49.1' + customSettingRecordObj);
            
            // Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
            Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator());   
                    
            //Act
            Test.startTest();
            List<String> stringElements = ZeroClickCrmIntegrationHandler.getCrmFields(customSettingRecordObj.Name, objectName);
            System.debug('debug line ::157:: '+ customSettingRecordObj.Name +':::objectName:::'+objectName);
            List<String> output = CrmMetadataSyncService.fetchCrmFields(customSettingRecordObj.Name, objectName);
            Test.stopTest();
            
            //Assert
            System.assert(stringElements!=null, 'By providing the CRMtype, The returned list should not be null.');
            Assert.isFalse(stringElements.isEmpty(), 'The returned list should contain Salesforce fields.');
            System.debug('ZeroClickCrmIntegrationHandlerTest::65::' + stringElements);
            Assert.isTrue(stringElements.contains('Street Address'), 'The list must include the Street Address field.');
            
            Assert.isNotNull(output, 'The fetchCrmFields of CrmMetadataSyncService class should return a string' );
            Assert.isFalse(output.isEmpty(), 'The returned list should contain Salesforce fields.');
            //Assert.areEqual('(Street Address)', output.[0], 'The fetchCrmFields of CrmMetadataSyncService class should return string, Street Address' );
            System.debug('debug line ::113:: '+ output);
        }  
        
        
        @isTest
        static void testGetCrmFieldsWithTypesWithProviderHubspot(){
        
        //Arrange
        //Salesforce Object - lead/contact  Refer UI -> field Mapping
        String objectName = 'contact';
        Integration_Status__c customSettingRecord = Integration_Status__c.getInstance('hubspot'); 
        
		// Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
        Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator());  

        //Act
        Test.startTest();
        Map<String,String> objMap = ZeroClickCrmIntegrationHandler.getCrmFieldsWithTypes(customSettingRecord.Name, objectName);
        Map<String,String> mapObject = CrmMetadataSyncService.fetchCrmFieldsWithTypes('hubspot', 'Contact');
        Test.stopTest();
        
        //Assert
        Assert.isNotNull(objMap , 'By providing the CRMtype, there should be some allowed objects in the string');
        Assert.isFalse(objMap.isEmpty(), 'The returned map should contain elements');
    	System.debug('ZeroClickCrmIntegrationHandlerTest::88::' + objMap);
        Assert.isTrue(objMap.containsKey('Street Address'), 'The map should contain the key "Street Address"');   
        // Nov 13, 2026: the field's own HubSpot type is returned (the mock property is a "string").
        Assert.areEqual('string', objMap.get('Street Address'), 'The value for "Street Address" should be HubSpot\'s type "string"');    
            
        Assert.isNotNull(mapObject, 'The fetchCrmFieldsWithTypes of CrmMetadataSyncService class should return a string' );
        Assert.isFalse(mapObject.isEmpty(), 'The returned list should contain Salesforce fields.');
        // Nov 13, 2026: the field's own HubSpot type is returned (the mock property is a "string").
        Assert.areEqual('string', objMap.get('Street Address'), 'The value for "Street Address" should be HubSpot\'s type "string"');    
        System.debug('debug line ::113:: '+ mapObject);    //{Street Address=text}
    } 
    @isTest
        static void testGetCrmFieldsWithTypesWithProviderMonday(){
        
        //Arrange
        //Salesforce Object - lead/contact  Refer UI -> field Mapping
        String objectName = 'contact';
        Integration_Status__c customSettingRecord = Integration_Status__c.getInstance('monday'); 
        
		// Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
        Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator());  

        //Act
        Test.startTest();
        Map<String,String> objMap = ZeroClickCrmIntegrationHandler.getCrmFieldsWithTypes(customSettingRecord.Name, objectName);
        Map<String,String> mapObject = CrmMetadataSyncService.fetchCrmFieldsWithTypes('monday', 'Contact');
        Test.stopTest();
        
        //Assert
        Assert.isNotNull(objMap , 'By providing the CRMtype, there should be some allowed objects in the string');
        Assert.isFalse(objMap.isEmpty(), 'The returned map should contain elements');
    	System.debug('ZeroClickCrmIntegrationHandlerTest::88::' + objMap);
        Assert.isTrue(objMap.containsKey('Street Address'), 'The map should contain the key "Street Address"');   
        Assert.areEqual('text', objMap.get('Street Address'), 'The value for "Street Address" should be "text"');    
            
        Assert.isNotNull(mapObject, 'The fetchCrmFieldsWithTypes of CrmMetadataSyncService class should return a string' );
        Assert.isFalse(mapObject.isEmpty(), 'The returned list should contain Salesforce fields.');
        Assert.areEqual('text', objMap.get('Street Address'), 'The value for "Street Address" should be "text"');    
        System.debug('debug line ::113:: '+ mapObject);    //{Street Address=text}
    } 
        @isTest
        static void testGetSalesforceFieldsWithTypes(){
            //Arrange
            String objectApiName = 'contact';
            
            //Act    
            Test.startTest();
            Map<String,String> objMap = ZeroClickCrmIntegrationHandler.getSalesforceFieldsWithTypes(objectApiName);
            Test.stopTest();
            
            //Assert
            Assert.isNotNull(objMap , 'By providing the CRMtype, there should be some allowed objects in the string');   
            Assert.isFalse(objMap.isEmpty(), 'The returned map should contain elements');
            System.debug('ZeroClickCrmIntegrationHandlerTest::106::' + objMap);
            Assert.isTrue(objMap.containsKey('Account ID'), 'The list must include the standard Id field.');
        }  
		
        @isTest
        static void testSaveMappings(){
            
            //Arrange
            String provider = 'hubspot';
            String sfObject = 'contact';
            String crmObject = 'lead'; 
           // Generate a list containing 1 mapping wrappers
        	List<ZeroClickCrmIntegrationHandler.MappingWrapper> testMappings = WrapperUsage(1);
               
           //Act  
           Test.startTest();
           ZeroClickCrmIntegrationHandler.saveMappings(provider, sfObject, crmObject,testMappings );
           Test.stopTest(); 
        
           Integration_Field_Mapping__c newRecord = [SELECT Id, Salesforce_Field__c, CRM_Field__c FROM Integration_Field_Mapping__c];
            //Assert
            System.debug('newRecord:::::'+ newRecord);
            System.assertEquals('Billing_Street_0', newRecord.Salesforce_Field__c );
            System.assertEquals('Street_Address_0', newRecord.CRM_Field__c );
        }
        
        @isTest
        static void testGetMappings(){
            
            //Arrange
            String provider = 'hubspot';
            String sfObject = 'contact';
            String crmObject = 'lead'; 
            createDatabaseMappings('hubspot', 'contact', 'lead', 1 );
               
           //Act  
           Test.startTest();
           List<ZeroClickCrmIntegrationHandler.MappingWrapper> realMapping = ZeroClickCrmIntegrationHandler.getMappings(provider, sfObject, crmObject );
           Test.stopTest(); 
        
                     
            //Assert
            System.debug('newRecord::189:::'+ realMapping);
           Assert.isNotNull(realMapping, 'The returned list should not be null');
           Assert.areEqual(1, realMapping.size(), 'The list should contain exactly 1 mapping wrappers');
           Assert.areEqual('Billing_Street_0', realMapping[0].sfField, 'The first Salesforce field mapping is incorrect');
           Assert.areEqual('Street_Address_0', realMapping[0].crmField, 'The first CRM field mapping is incorrect');
        
        }
        //---------------------------------------------------------
        //deleteMapping
        //---------------------------------------------------------
		@isTest
        static void testDeleteMapping(){
            
            //Arrange
            String provider = 'hubspot' ;
            String sfObject = 'contact';
            String crmObject = 'lead'; 
            String sfField = 'Billing_Street_0'; 
    		String crmField = 'Street_Address_0';
            createDatabaseMappings( provider,  sfObject,  crmObject, 1);
                
            //Act
            Test.startTest();
            ZeroClickCrmIntegrationHandler.deleteMapping( provider,  sfObject,  crmObject,  sfField,  crmField);
            Test.stopTest();
            
            List<Integration_Field_Mapping__c> toDelete = [SELECT Id, Provider__c, Salesforce_Object__c, CRM_Object__c,Salesforce_Field__c, CRM_Field__c FROM Integration_Field_Mapping__c LIMIT 1];
		
			//Assert
			System.debug('toDelete Debug Line::213:: '+ toDelete);
			Assert.isTrue(toDelete.isEmpty(), 'The record should have been deleted from the database');
            Assert.areEqual(0, toDelete.size());
        }
    	/**
         * test method for FetchMondayRecords method of CrmMetadataSyncService class
         */
        @isTest
        static void testFetchMondayRecords(){
            
            //Arrange
            String objectName = 'contact';
            Integration_Status__c customSettingRecord = Integration_Status__c.getInstance('monday'); 
            System.debug('customSettingRecord::49' + customSettingRecord);
            
            // Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
            Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator()); 
            
            //Act
            Test.startTest();
            List<Map<String,Object>> records = CrmMetadataSyncService.fetchMondayRecords(objectName);
            Test.stopTest();
            
            //Assert
            Assert.isNotNull(records, 'the list can not be null ');
            Assert.isNotNull(records, 'fetchMondayRecords should return a non-null list');
            Assert.isFalse(records.isEmpty(), 'The returned list should contain at least one record, can not be empty');
            
            Map<String,Object> firstRecord = records[0];
            Assert.areEqual('John Doe', firstRecord.get('name'), 'The record name should match the mocked item name');
            Assert.areEqual('123 Main St', firstRecord.get('col1'), 'The record should contain the mocked column value keyed by column id');
            
            System.debug('testFetchMondayRecords records:: ' + records);
            
        }

        
        //MOCK RESPONSE created for the web callout 
        public class MockHttpResponseGenerator implements HttpCalloutMock{
            public HTTPResponse respond(HTTPRequest req) {
                
                HttpResponse response = new HttpResponse();
                response.setHeader('Content-Type', 'application/json');
                response.setStatusCode(200);
                //response.setBody('{ "results": [ { "updatedAt": "2024-09-12T14:22:56.844Z", "createdAt": "2020-06-30T15:57:37.277Z", "name": "address", "label": "Street Address", "type": "string", "fieldType": "text", "description": "Contacts street address, including apartment or unit number.", "groupName": "contactinformation", "options": [], "displayOrder": 6, "calculated": false, "externalOptions": false, "hasUniqueValue": false, "hidden": false, "hubspotDefined": true, "modificationMetadata": { "archivable": true, "readOnlyDefinition": true, "readOnlyValue": false }, "formField": true, "dataSensitivity": "non_sensitive" } ] }}');
                
                if (req.getEndpoint().contains('hubapi.com')) {
                    response.setBody('{ "results": [ { "updatedAt": "2024-09-12T14:22:56.844Z", "createdAt": "2020-06-30T15:57:37.277Z", "name": "address", "label": "Street Address", "type": "string", "fieldType": "text", "description": "Contacts street address, including apartment or unit number.", "groupName": "contactinformation", "options": [], "displayOrder": 6, "calculated": false, "externalOptions": false, "hasUniqueValue": false, "hidden": false, "hubspotDefined": true, "modificationMetadata": { "archivable": true, "readOnlyDefinition": true, "readOnlyValue": false }, "formField": true, "dataSensitivity": "non_sensitive" } ] }}');
                }
                else if (req.getEndpoint().contains('monday.com')) {
                    // Monday.com GraphQL shape - covers BOTH callouts:
                    // 1) getMondayBoardId() -> needs data.boards[].id/name
                    // 2) fetchFields()      -> needs data.boards[].columns[].title
                    response.setBody('{'
                                     + '"data": {'
                                     + '"boards": [{'
                                     + '"id": "12345",'
                                     + '"name": "Contacts",'
                                     + '"columns": [{'
                                     + '"id": "col1",'
                                     + '"title": "Street Address",'
                                     + '"type": "text"'
                                     + '}],'
                                     + '"items_page": {'
                                     + '"items": [{'
                                     + '"id": "item1",'
                                     + '"name": "John Doe",'
                                     + '"column_values": [{'
                                     + '"id": "col1",'
                                     + '"text": "123 Main St",'
                                     + '"value": "\\"123 Main St\\""'
                                     + '}]'
                                     + '}]'
                                     + '}'
                                     + '}]'
                                     + '}'
                                     + '}');
                }
                else if (req.getEndpoint().contains('zohoapis')) {
                    response.setBody('{"fields":[{"field_label":"Street Address"}]}');
                }
                else{
                    response.setBody('{}');
                }
                return response;
            }
        } 
  }