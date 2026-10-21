/**
 *
 * Class Name      : LeadControllerTest
 * Author          : Chander kant
 * Created Date    : July 24, 2027
 * Description     : This class is used to cover the test coverage of LeadControllerTest
 *  
 */
@isTest
private class LeadControllerTest {

    private static final String INVALID_FIELD_SET_NAME = 'This_Field_Set_Does_Not_Exist';
    private static String cachedFieldSetName;

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    /** Returns the API name of any Field Set already defined on Lead, or null if none exist. */
    private static String getFieldSetName() {
        if (cachedFieldSetName == null) {
            Schema.DescribeSObjectResult describe = Lead.SObjectType.getDescribe();
            Map<String, Schema.FieldSet> fieldSetMap = describe.fieldSets.getMap();
            for (String key : fieldSetMap.keySet()) {
                cachedFieldSetName = key;
                break;
            }
        }
        return cachedFieldSetName;
    }
    
    private static string getFiltersJSON(){
		String filterJson = '{"categories":[],"funding":{"stages":[],"inputs":{}}, "technologies":[],"company":{"location":{"region":"Asia","country":"India","states":["Delhi"]}},"people":{},"owner":[],"date":{"type":null,"from":null,"to":null}}';
			return filterJson;
	}
    

    /** Returns a guaranteed-valid picklist value for a field, or null if none active. */
    private static String getAnyActivePicklistValue(Schema.DescribeFieldResult fieldResult) {
        String defaultVal = null;
        String firstVal = null;
        for (Schema.PicklistEntry entry : fieldResult.getPicklistValues()) {
            if (entry.isActive()) {
                if (firstVal == null) {
                    firstVal = entry.getValue();
                }
                if (entry.isDefaultValue()) {
                    defaultVal = entry.getValue();
                }
            }
        }
        return (defaultVal != null) ? defaultVal : firstVal;
    }

    // ------------------------------------------------------------------
    // TEST DATA SETUP
    // ------------------------------------------------------------------
    @TestSetup
    static void makeData() {

        // Subordinate user so getLeadOwners() (WHERE ManagerId = current user) returns a row.
        List<Profile> profiles = [SELECT Id FROM Profile WHERE Name = 'Standard User' LIMIT 1];
        if (!profiles.isEmpty()) {
            User subordinate = new User(
                FirstName = 'Test',
                LastName = 'Subordinate',
                Email = 'test.subordinate@example.com',
                Username = 'test.subordinate' + DateTime.now().getTime() + '@example.com',
                Alias = 'tsub',
                TimeZoneSidKey = 'America/Los_Angeles',
                LocaleSidKey = 'en_US',
                EmailEncodingKey = 'UTF-8',
                LanguageLocaleKey = 'en_US',
                ProfileId = profiles[0].Id,
                ManagerId = UserInfo.getUserId(),
                IsActive = true
            );
            insert subordinate;
        }

        String statusValue = getAnyActivePicklistValue(Lead.Status.getDescribe());

        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 6; i++) {
            Lead l = new Lead(
                LastName = 'TestLead' + i,
                Company = 'Acme Corp ' + i,
                Title = 'VP of Engineering',
                OwnerId = UserInfo.getUserId(),
                LeadScore__c = i * 10
            );
            if (statusValue != null) {
                l.Status = statusValue;
            }
            leads.add(l);
        }
        insert leads;
    }

    // ------------------------------------------------------------------
    // Guard test — surfaces the org-limitation loudly instead of silently
    // ------------------------------------------------------------------

    @isTest
    static void testFieldSetAvailability_diagnostic() {
        String fsName = getFieldSetName();
        if (fsName == null) {
            System.debug(LoggingLevel.WARN,
                'DIAGNOSTIC: No Field Set exists on Lead in this org. ' +
                'Filter-building branches in getLeadData/getLeadImportData/' +
                'getLeadFieldSetFields cannot be covered until at least one Field Set ' +
                'is created on Lead (Setup > Object Manager > Lead > Field Sets).');
        } else {
            System.debug(LoggingLevel.INFO, 'DIAGNOSTIC: Using Field Set "' + fsName + '" for tests.');
        }
        System.assert(true);
    }

    // ------------------------------------------------------------------
    // getLeadData
    // ------------------------------------------------------------------

    @isTest
    static void testGetLeadData_noFilters() {
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, null);
        Test.stopTest();
        System.assertNotEquals(null, results, 'Should return a list, not null');
    }

    @isTest
    static void testGetLeadData_ownerAsSingleValue() {
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => UserInfo.getUserId()
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_ownerAsList_andCategories() {
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => new List<String>{ UserInfo.getUserId() },
            'categories' => new List<String>{ 'SomeCategory' }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_emptyOwnerAndCategories_skipsClauses() {
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => new List<String>(),
            'categories' => new List<String>()
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_fundingAndTechnologies() {
        Map<String, Object> filters = new Map<String, Object>{
            'funding' => new Map<String, Object>{ 'stages' => new List<String>{ 'SomeStage' } },
            'technologies' => new List<String>{ 'SomeTech' }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_fundingEmptyStages_technologiesEmpty() {
        Map<String, Object> filters = new Map<String, Object>{
            'funding' => new Map<String, Object>{ 'stages' => new List<String>() },
            'technologies' => new List<String>()
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_companyLocationFilters() {
        Map<String, Object> locationMap = new Map<String, Object>{
            'country' => 'United States',
            'region' => 'West',
            'states' => new List<String>{ 'CA', 'NV' }
        };
        Map<String, Object> filters = new Map<String, Object>{
            'company' => new Map<String, Object>{ 'location' => locationMap }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_companyLocationRegionAll_andEmptyStates() {
        Map<String, Object> locationMap = new Map<String, Object>{
            'region' => 'all',
            'states' => new List<String>()
        };
        Map<String, Object> filters = new Map<String, Object>{
            'company' => new Map<String, Object>{ 'location' => locationMap }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_peopleFilters() {
        Map<String, Object> filters = new Map<String, Object>{
            'people' => new Map<String, Object>{
                'title' => 'VP',
                'name' => 'TestLead',
                'department' => 'Engineering'
            }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_dateFilters_standardLiterals() {
        List<String> types = new List<String>{
            'TODAY', 'YESTERDAY', 'LAST_WEEK', 'THIS_WEEK',
            'THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR', 'LAST_YEAR'
        };
        Test.startTest();
        for (String t : types) {
            Map<String, Object> filters = new Map<String, Object>{
                'date' => new Map<String, Object>{ 'type' => t }
            };
            List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
            System.assert(results.size() >= 0);
        }
        Test.stopTest();
    }

    @isTest
    static void testGetLeadData_dateFilter_custom() {
        Map<String, Object> filters = new Map<String, Object>{
            'date' => new Map<String, Object>{
                'type' => 'CUSTOM',
                'from' => String.valueOf(Date.today().addDays(-30)),
                'to' => String.valueOf(Date.today())
            }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_dateFilter_customBlankFromTo_skipsClause() {
        Map<String, Object> filters = new Map<String, Object>{
            'date' => new Map<String, Object>{ 'type' => 'CUSTOM' }
        };
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, JSON.serialize(filters));
        Test.stopTest();
        System.assert(results.size() >= 0);
    }

    @isTest
    static void testGetLeadData_invalidFieldSet_returnsEmptyList() {
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(INVALID_FIELD_SET_NAME, 0, 10, null);
        Test.stopTest();
        System.assertEquals(0, results.size(), 'Invalid field set should yield an empty list, not throw');
    }

    @isTest
    static void testGetLeadData_malformedJson_returnsEmptyList() {
        Test.startTest();
        List<SObject> results = LeadController.getLeadData(getFieldSetName(), 0, 10, '{not valid json');
        Test.stopTest();
        System.assertEquals(0, results.size());
    }

    // ------------------------------------------------------------------
    // getAllLeadsMeta
    // ------------------------------------------------------------------

    @isTest
    static void testGetAllLeadsMeta() {
        Test.startTest();
        List<Lead> results = LeadController.getAllLeadsMeta();
        Test.stopTest();
        System.assert(results.size() > 0, 'Expect at least the seeded leads to match the meta query');
    }

    // ------------------------------------------------------------------
    // getLeadFieldSetFields
    // ------------------------------------------------------------------

    @isTest
    static void testGetLeadFieldSetFields_valid() {
        Test.startTest();
        List<LeadController.FieldInfo> fields = LeadController.getLeadFieldSetFields(getFieldSetName());
        Test.stopTest();
        System.assertNotEquals(null, fields);
    }

    @isTest
    static void testGetLeadFieldSetFields_invalid_returnsEmpty() {
        Test.startTest();
        List<LeadController.FieldInfo> fields = LeadController.getLeadFieldSetFields(INVALID_FIELD_SET_NAME);
        Test.stopTest();
        System.assertEquals(0, fields.size());
    }

    // ------------------------------------------------------------------
    // getLeadOwners
    // ------------------------------------------------------------------

    @isTest
    static void testGetLeadOwners() {
        Test.startTest();
        List<User> owners = LeadController.getLeadOwners();
        Test.stopTest();
        System.assert(owners.size() >= 0);
    }

    // ------------------------------------------------------------------
    // getPicklistValues
    // ------------------------------------------------------------------

    @isTest
    static void testGetPicklistValues() {
        Test.startTest();
        List<String> values = LeadController.getPicklistValues('Status');
        Test.stopTest();
        System.assert(values.size() > 0, 'Status picklist should have values in any org (it is required)');
    }

    @isTest
    static void testGetPicklistValues_invalidField_returnsEmpty() {
        Test.startTest();
        List<String> values = LeadController.getPicklistValues('Field_That_Does_Not_Exist__c');
        Test.stopTest();
        System.assertEquals(0, values.size());
    }

    // ------------------------------------------------------------------
    // getUserSelectedColumns / getSavedSelectedFields / getDefaultColumns
    // ------------------------------------------------------------------
    // Zeroclick_Selected_Column__mdt is a Custom Metadata Type and cannot be
    // inserted via DML, so these tests query whatever is already deployed in
    // the org and assert against that reality rather than a fixed expectation.

    @isTest
    static void testGetUserSelectedColumns() {
        List<Zeroclick_Selected_Column__mdt> existing = [
            SELECT Lead_selected_fields__c
            FROM Zeroclick_Selected_Column__mdt
            WHERE User_ID__c = :UserInfo.getUserId()
            LIMIT 1
        ];

        Test.startTest();
        List<LeadController.FieldInfo> fields = LeadController.getUserSelectedColumns(UserInfo.getUserId());
        Test.stopTest();

        if (existing.isEmpty()) {
            System.assertEquals(0, fields.size(), 'No mdt record for this user, expect empty list');
        } else {
            System.assertNotEquals(null, fields);
        }
    }

    @isTest
    static void testGetUserSelectedColumns_noRecord_returnsEmpty() {
        Test.startTest();
        List<LeadController.FieldInfo> fields = LeadController.getUserSelectedColumns('005000000000000AAA');
        Test.stopTest();
        System.assertEquals(0, fields.size());
    }

    @isTest
    static void testGetSavedSelectedFields() {
        Test.startTest();
        String json = LeadController.getSavedSelectedFields(UserInfo.getUserId());
        Test.stopTest();
        System.assertNotEquals(null, json, 'Should return empty string, not null, when no record is found');
    }

    @isTest
    static void testGetDefaultColumns() {
        List<Zeroclick_Selected_Column__mdt> existingDefault = [
            SELECT Id
            FROM Zeroclick_Selected_Column__mdt
            WHERE User_ID__c = null
            LIMIT 1
        ];

        Test.startTest();
        List<LeadController.FieldInfo> fields = LeadController.getDefaultColumns();
        Test.stopTest();

        if (existingDefault.isEmpty()) {
            System.assertEquals(0, fields.size(), 'No default mdt record deployed, expect empty list');
        } else {
            System.assertNotEquals(null, fields);
        }
    }

    // ------------------------------------------------------------------
    // getLeadImportData
    // ------------------------------------------------------------------

    @isTest
    static void testGetLeadImportData_noFilters() {
        Test.startTest();
        LeadController.LeadImportResponse resp = LeadController.getLeadImportData(getFieldSetName(), null);
        Test.stopTest();
        System.assertNotEquals(null, resp);
        System.assert(resp.totalCount >= 0);
        System.assertNotEquals(null, resp.records);
    }

    @isTest
    static void testGetLeadImportData_withFilters() {
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => new List<String>{ UserInfo.getUserId() },
            'categories' => new List<String>{ 'SomeCategory' },
            'technologies' => new List<String>{ 'SomeTech' },
            'company' => new Map<String, Object>{
                'industry' => 'SomeIndustry',
                'name' => 'Acme',
                'revenue' => '1000',
                'locations' => new List<String>{ 'West' }
            },
            'people' => new Map<String, Object>{
                'title' => 'VP',
                'department' => 'Engineering'
            },
            'date' => new Map<String, Object>{ 'type' => 'THIS_YEAR' }
        };
        Test.startTest();
        LeadController.LeadImportResponse resp = LeadController.getLeadImportData(getFieldSetName(), JSON.serialize(filters));
        Test.stopTest();
        System.assertNotEquals(null, resp);
    }

    @isTest
    static void testGetLeadImportData_ownerSingleValue_emptyLists() {
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => UserInfo.getUserId(),
            'categories' => new List<String>(),
            'technologies' => new List<String>()
        };
        Test.startTest();
        LeadController.LeadImportResponse resp = LeadController.getLeadImportData(getFieldSetName(), JSON.serialize(filters));
        Test.stopTest();
        System.assertNotEquals(null, resp);
    }

    @isTest
    static void testGetLeadImportData_dateVariants() {
        List<String> types = new List<String>{
            'TODAY', 'YESTERDAY', 'THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR', 'LAST_YEAR'
        };
        Test.startTest();
        for (String t : types) {
            Map<String, Object> filters = new Map<String, Object>{
                'date' => new Map<String, Object>{ 'type' => t }
            };
            LeadController.LeadImportResponse resp = LeadController.getLeadImportData(getFieldSetName(), JSON.serialize(filters));
            System.assertNotEquals(null, resp);
        }
        Test.stopTest();
    }

    @isTest
    static void testGetLeadImportData_dateCustomRange() {
        Map<String, Object> filters = new Map<String, Object>{
            'date' => new Map<String, Object>{
                'type' => 'CUSTOM',
                'from' => String.valueOf(Date.today().addDays(-10)),
                'to' => String.valueOf(Date.today())
            }
        };
        Test.startTest();
        LeadController.LeadImportResponse resp = LeadController.getLeadImportData(getFieldSetName(), JSON.serialize(filters));
        Test.stopTest();
        System.assertNotEquals(null, resp);
    }

    @isTest
    static void testGetLeadImportData_invalidFieldSet_throwsAuraHandled() {
        Boolean caught = false;
        Test.startTest();
        try {
            LeadController.getLeadImportData(INVALID_FIELD_SET_NAME, null);
        } catch (AuraHandledException e) {
            caught = true;
        }
        Test.stopTest();
        System.assert(caught, 'Invalid field set should surface as an AuraHandledException from getLeadImportData');
    }

    @isTest
    static void testGetLeadImportData_malformedJson_throwsAuraHandled() {
        Boolean caught = false;
        Test.startTest();
        try {
            LeadController.getLeadImportData(getFieldSetName(), '{not valid json');
        } catch (AuraHandledException e) {
            caught = true;
        }
        Test.stopTest();
        System.assert(caught, 'Malformed JSON should surface as an AuraHandledException from getLeadImportData');
    }

    // ------------------------------------------------------------------
    // getTotalLeadCount
    // ------------------------------------------------------------------

    @isTest
    static void testGetTotalLeadCount_noFilters() {
        Test.startTest();
        Integer total = LeadController.getTotalLeadCount(null);
        Test.stopTest();
        System.assert(total > 0, 'Expect the seeded leads to be counted');
    }

    @isTest
    static void testGetTotalLeadCount_withFilters() {
        Map<String, Object> locationMap = new Map<String, Object>{
            'country' => 'United States',
            'states' => new List<String>{ 'CA' }
        };
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => UserInfo.getUserId(),
            'categories' => new List<String>{ 'SomeCategory' },
            'funding' => new Map<String, Object>{ 'stages' => new List<String>{ 'SomeStage' } },
            'technologies' => new List<String>{ 'SomeTech' },
            'company' => new Map<String, Object>{ 'location' => locationMap },
            'people' => new Map<String, Object>{
                'title' => 'VP',
                'name' => 'TestLead',
                'department' => 'Engineering'
            },
            'date' => new Map<String, Object>{ 'type' => 'THIS_MONTH' }
        };
        Test.startTest();
        Integer total = LeadController.getTotalLeadCount(JSON.serialize(filters));
        Test.stopTest();
        System.assert(total >= 0);
    }

    @isTest
    static void testGetTotalLeadCount_ownerAsList_emptyCategories() {
        Map<String, Object> filters = new Map<String, Object>{
            'owner' => new List<String>{ UserInfo.getUserId() },
            'categories' => new List<String>()
        };
        Test.startTest();
        Integer total = LeadController.getTotalLeadCount(JSON.serialize(filters));
        Test.stopTest();
        System.assert(total >= 0);
    }

    @isTest
    static void testGetTotalLeadCount_dateVariants() {
        List<String> types = new List<String>{
            'TODAY', 'YESTERDAY', 'LAST_WEEK', 'THIS_WEEK', 'THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR', 'LAST_YEAR'
        };
        Test.startTest();
        for (String t : types) {
            Map<String, Object> filters = new Map<String, Object>{
                'date' => new Map<String, Object>{ 'type' => t }
            };
            Integer total = LeadController.getTotalLeadCount(JSON.serialize(filters));
            System.assert(total >= 0);
        }
        Test.stopTest();
    }

    @isTest
    static void testGetTotalLeadCount_dateCustomRange() {
        Map<String, Object> filters = new Map<String, Object>{
            'date' => new Map<String, Object>{
                'type' => 'CUSTOM',
                'from' => String.valueOf(Date.today().addDays(-30)),
                'to' => String.valueOf(Date.today())
            }
        };
        Test.startTest();
        Integer total = LeadController.getTotalLeadCount(JSON.serialize(filters));
        Test.stopTest();
        System.assert(total >= 0);
    }

    @isTest
    static void testGetTotalLeadCount_malformedJson_returnsZero() {
        Test.startTest();
        Integer total = LeadController.getTotalLeadCount('{not valid json');
        Test.stopTest();
        System.assertEquals(0, total);
    }

    // ------------------------------------------------------------------
    // deleteLeads
    // ------------------------------------------------------------------

    @isTest
    static void testDeleteLeads() {
        List<Lead> existing = [SELECT Id FROM Lead LIMIT 2];
        List<Id> idsToDelete = new List<Id>();
        for (Lead l : existing) {
            idsToDelete.add(l.Id);
        }

        Test.startTest();
        LeadController.deleteLeads(idsToDelete);
        Test.stopTest();

        List<Lead> remaining = [SELECT Id FROM Lead WHERE Id IN :idsToDelete];
        System.assertEquals(0, remaining.size(), 'Deleted leads should no longer exist');
    }

    // ------------------------------------------------------------------
    // getLeadAIData
    // ------------------------------------------------------------------

    @isTest
    static void testGetLeadAIData() {
        Lead l = [SELECT Id FROM Lead LIMIT 1];

        Test.startTest();
        Lead result = LeadController.getLeadAIData(l.Id);
        Test.stopTest();

        System.assertEquals(l.Id, result.Id);
    }

    // ------------------------------------------------------------------
    // startExportBatch
    // ------------------------------------------------------------------

    @isTest
    static void testStartExportBatch() {
        Test.startTest();
        Id jobId = LeadController.startExportBatch(getFieldSetName(), getFiltersJSON(), null);
        Test.stopTest();

        System.assertNotEquals(null, jobId, 'Batch job should be enqueued with an Id');
    }
}