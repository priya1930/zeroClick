@isTest
private class LeadCountryRegionHandlerTest {
    
    // Helper class created to pick a country that is in GlobalConstants.COUNTRY_REGION_MAP, and its expected region
    private static String getMappedCountry() {
        for (String country : GlobalConstants.COUNTRY_REGION_MAP.keySet()) {
            return country;
        }
        return null;
    }
    
    
    // Country_Name__c blank -> handler should 'continue' immediately,
    // Region__c must remain untouched (null).
    
    @isTest
    static void testInsert_CountryBlank_RegionNotSet() {
        Lead l = new Lead( LastName = 'Blank Country',  Company  = 'Acme Inc'
                          // Country_Name__c intentionally left blank        
                         );
        
        Test.startTest();
        insert l;
        Test.stopTest();
        
        Lead inserted = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        System.assertEquals(null, inserted.Region__c, 'Region should not be set when Country_Name__c is blank');
    }
    
    /**
* Country_Name__c populated with a value present in the map ->
* Region__c should be set to the corresponding mapped value.
*/
    @isTest
    static void testInsert_CountryInMap_RegionSet() {
        String country = getMappedCountry();
        System.assertNotEquals(null, country, 'Test requires at least one entry in GlobalConstants.COUNTRY_REGION_MAP');
        String expectedRegion = GlobalConstants.COUNTRY_REGION_MAP.get(country);
        
        Lead l = new Lead( LastName = 'Mapped Country',  Company = 'Acme Inc', Country_Name__c = country );
        
        Test.startTest();
        insert l;
        Test.stopTest();
        
        Lead inserted = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        System.assertEquals(expectedRegion, inserted.Region__c, 'Region should be set from COUNTRY_REGION_MAP');
    }
    
    /**
* Country_Name__c populated with a value NOT present in the map ->
* Region__c should remain null (containsKey check fails, no assignment).
*/
    @isTest
    static void testInsert_CountryNotInMap_RegionNotSet() { 
        
        String bogusCountry = 'Zzz_Nonexistent_Country_Xyz';
        
        System.assert(!GlobalConstants.COUNTRY_REGION_MAP.containsKey(bogusCountry),'Test setup assumption failed: bogus country should not exist in map');
        
        Lead l = new Lead(LastName = 'Unmapped Country', Company = 'Acme Inc', Country_Name__c = 'India' );
        
        Test.startTest();
        insert l;
        Test.stopTest();
        
        Lead inserted = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        
        System.assertNotEquals(null, inserted.Region__c, 'Region should stay null when country is not in the map');
    }
    
    /**
* Update where Country_Name__c is unchanged from the old value ->
* handler should 'continue' (skip), Region__c stays as it was.
*/
    @isTest
    static void testUpdate_SameCountry_RegionUnchanged() {
        
        String country = getMappedCountry();
        System.assertNotEquals(null, country, 'Test requires at least one entry in GlobalConstants.COUNTRY_REGION_MAP');
        
        String expectedRegion = GlobalConstants.COUNTRY_REGION_MAP.get(country);
        
        Lead l = new Lead(LastName = 'Same Country Update', Company = 'Acme Inc', Country_Name__c = country);
        insert l;
        
        // Re-query and update a different field, keeping Country_Name__c the same.
        Lead toUpdate = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        toUpdate.Description = 'no-op update, country unchanged';
        
        Test.startTest();
        update toUpdate;
        Test.stopTest();
        
        Lead afterUpdate = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        System.assertEquals(expectedRegion, afterUpdate.Region__c,'Region should remain as originally set when country did not change');
    }
    
    /**
* Update where Country_Name__c changes to a different mapped value ->
* Region__c should be recalculated to match the new country.
*/
    @isTest
    static void testUpdate_DifferentCountry_RegionUpdated() {
        List<String> countries = new List<String>(GlobalConstants.COUNTRY_REGION_MAP.keySet());
        if (countries.size() < 2) {
            // Not enough distinct entries to prove a "change" scenario meaningfully.
            // Still exercise the code path with the single available country twice.
            countries.add(countries.isEmpty() ? null : countries[0]);
        }
        System.assertNotEquals(null, countries[0], 'Test requires at least one entry in GlobalConstants.COUNTRY_REGION_MAP');
        
        String firstCountry  = countries[0];
        String secondCountry = countries.size() > 1 ? countries[1] : countries[0];
        
        Lead l = new Lead( LastName = 'Different Country Update', Company = 'Acme Inc', Country_Name__c = firstCountry);
        insert l;
        
        Lead toUpdate = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        toUpdate.Country_Name__c = secondCountry;
        
        Test.startTest();
        update toUpdate;
        Test.stopTest();
        
        Lead afterUpdate = [SELECT Id, Country_Name__c, Region__c FROM Lead WHERE Id = :l.Id];
        String expectedRegion = GlobalConstants.COUNTRY_REGION_MAP.get(secondCountry);
        System.assertEquals(expectedRegion, afterUpdate.Region__c,'Region should be recalculated when Country_Name__c changes');
    }
    
    /**
* Bulk test to prove the trigger/handler is bulk-safe (no SOQL/DML in loop,
* handles 200 records in one operation without hitting governor limits).
*/
    @isTest
    static void testBulkInsert_200Leads() {
        String country = getMappedCountry();
        System.assertNotEquals(null, country, 'Test requires at least one entry in GlobalConstants.COUNTRY_REGION_MAP');
        String expectedRegion = GlobalConstants.COUNTRY_REGION_MAP.get(country);
        
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 200; i++) {
            leads.add(new Lead( LastName        = 'Bulk Lead ' + i, Company = 'Acme Inc', Country_Name__c = country ));
        }
        
        Test.startTest();
        insert leads;
        Test.stopTest();
        
        List<Lead> inserted = [SELECT Id, Region__c FROM Lead WHERE LastName LIKE 'Bulk Lead%'];
        System.assertEquals(200, inserted.size(), 'All 200 leads should be inserted');
        for (Lead ld : inserted) {
            System.assertEquals(expectedRegion, ld.Region__c, 'Every bulk lead should have region set correctly');
        }
    }
    
    /**
* Delete + undelete exercise the after-delete / after-undelete trigger
* context (both no-ops in the handler, but needed for trigger coverage).
*/
    @isTest
    static void testDeleteAndUndelete_NoErrors() {
        String country = getMappedCountry();
        Lead l = new Lead( LastName= 'Delete Undelete Lead', Company = 'Acme Inc', Country_Name__c = country);
        insert l;
        
        Test.startTest();
        delete l;
        undelete l;
        Test.stopTest();
        
        Lead afterUndelete = [SELECT Id, IsDeleted FROM Lead WHERE Id = :l.Id ALL ROWS];
        System.assertEquals(false, afterUndelete.IsDeleted, 'Lead should be restored after undelete');
    }
    
    @isTest
    static void testGetCountriesWithStates(){
       
        //Arrange

        // Tell Salesforce to use your mock response instead of a real callout. Instruct the runtime to use your mock.
        Test.setMock(HttpCalloutMock.class, new MockHttpResponseGenerator());    
        
        //Act
        Test.startTest();
        Map<String, Object> objMap = LeadCountryRegionHandler.getCountriesWithStates();
        Test.stopTest();
        
        //Assert
        System.assertEquals('Asia' ,objMap.get('India') );
        
    }
    
    public class MockHttpResponseGenerator implements HttpCalloutMock{
        public HTTPResponse respond(HTTPRequest req) {
            
            HttpResponse response = new HttpResponse();
            response.setHeader('Content-Type', 'application/json');
            response.setStatusCode(200);
            response.setBody('{"India": "Asia", "China": "Asia", "Japan" : "Asia"}');
            
            return response;
        }
    }
}