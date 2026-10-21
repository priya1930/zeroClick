@IsTest
private class ZeroClickDashboardControllerTest {

    @TestSetup
    static void setupData() {

        List<Lead> leads = new List<Lead>{
            new Lead(
                FirstName = 'Hardik',
                LastName = 'Sharma',
                Company = 'CODM Software',
                Email = 'hardik@test.com',
                Phone = '9999999999',
                Status = 'Open - Not Contacted',
                Title = 'Salesforce Developer'
            ),
            new Lead(
                FirstName = 'Rahul',
                LastName = 'Verma',
                Company = 'SaaS AI Labs',
                Email = 'rahul@test.com',
                Phone = '8888888888',
                Status = 'Open - Not Contacted',
                Title = 'Software Engineer'
            ),
            new Lead(
                FirstName = 'Aman',
                LastName = 'Singh',
                Company = 'Demo Technologies',
                Email = 'aman@demo.com',
                Phone = '7777777777',
                Status = 'Working - Contacted',
                Title = 'Sales Executive'
            )
        };

        insert leads;
    }


    /*
     * ============================================================
     * SEARCH BY NAME
     * ============================================================
     */
    @IsTest
    static void testFetchLeadsByName() {

        Test.startTest();

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads('Hardik');

        Test.stopTest();

        System.assertEquals(
            1,
            results.size(),
            'One Lead should be returned'
        );

        System.assertEquals(
            'Hardik Sharma',
            results[0].Name
        );

        System.assertEquals(
            'CODM Software',
            results[0].Company
        );

        System.assertEquals(
            'hardik@test.com',
            results[0].Email
        );
    }


    /*
     * ============================================================
     * SEARCH BY COMPANY
     * ============================================================
     */
    @IsTest
    static void testFetchLeadsByCompany() {

        Test.startTest();

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads('SaaS AI');

        Test.stopTest();

        System.assertEquals(
            1,
            results.size()
        );

        System.assertEquals(
            'SaaS AI Labs',
            results[0].Company
        );

        System.assertEquals(
            'Rahul Verma',
            results[0].Name
        );
    }


    /*
     * ============================================================
     * SEARCH BY EMAIL
     * ============================================================
     */
    @IsTest
    static void testFetchLeadsByEmail() {

        Test.startTest();

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads(
                'aman@demo.com'
            );

        Test.stopTest();

        System.assertEquals(
            1,
            results.size()
        );

        System.assertEquals(
            'Aman Singh',
            results[0].Name
        );

        System.assertEquals(
            'aman@demo.com',
            results[0].Email
        );
    }


    /*
     * ============================================================
     * PARTIAL SEARCH
     * ============================================================
     */
    @IsTest
    static void testFetchLeadsPartialSearch() {

        Test.startTest();

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads('Demo');

        Test.stopTest();

        System.assertEquals(
            1,
            results.size()
        );

        System.assertEquals(
            'Demo Technologies',
            results[0].Company
        );
    }


    /*
     * ============================================================
     * NO RESULTS
     * ============================================================
     */
    @IsTest
    static void testFetchLeadsNoMatch() {

        Test.startTest();

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads(
                'NoSuchLead12345'
            );

        Test.stopTest();

        System.assertEquals(
            0,
            results.size(),
            'No Lead should be returned'
        );
    }


    /*
     * ============================================================
     * BLANK SEARCH
     * ============================================================
     *
     * searchKey = ''
     *
     * Becomes:
     *
     * %%
     *
     * So the query can return existing Leads.
     */
    @IsTest
    static void testFetchLeadsBlankSearch() {

        Test.startTest();

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads('');

        Test.stopTest();

        System.assert(
            results.size() >= 3,
            'Blank search should return available Leads'
        );

        System.assert(
            results.size() <= 50,
            'Controller should respect the LIMIT 50'
        );
    }


    /*
     * ============================================================
     * VERIFY RETURNED FIELDS
     * ============================================================
     */
    @IsTest
    static void testFetchLeadsReturnedFields() {

        List<Lead> results =
            ZeroClickDashboardController.fetchLeads('Hardik');

        System.assertEquals(
            1,
            results.size()
        );

        Lead l = results[0];

        System.assertNotEquals(
            null,
            l.Id
        );

        System.assertEquals(
            'Hardik Sharma',
            l.Name
        );

        System.assertEquals(
            'CODM Software',
            l.Company
        );

        System.assertEquals(
            'hardik@test.com',
            l.Email
        );

        System.assertEquals(
            '9999999999',
            l.Phone
        );

        System.assertEquals(
            'Salesforce Developer',
            l.Title
        );
    }


    /*
     * ============================================================
     * INVALID FIELD SET
     * ============================================================
     *
     * Covers:
     *
     * if (fsMap.containsKey(fieldSetName))
     *
     * false branch
     */
    @IsTest
    static void testGetFieldSetColumnsInvalidFieldSet() {

        Test.startTest();

        List<Map<String, String>> results =
            ZeroClickDashboardController.getFieldSetColumns(
                'Field_Set_That_Does_Not_Exist'
            );

        Test.stopTest();

        System.assertNotEquals(
            null,
            results
        );

        System.assertEquals(
            0,
            results.size(),
            'Invalid field set should return an empty list'
        );
    }


    /*
     * ============================================================
     * NULL FIELD SET
     * ============================================================
     */
    @IsTest
    static void testGetFieldSetColumnsNull() {

        Test.startTest();

        List<Map<String, String>> results =
            ZeroClickDashboardController.getFieldSetColumns(null);

        Test.stopTest();

        System.assertNotEquals(
            null,
            results
        );

        System.assertEquals(
            0,
            results.size()
        );
    }


    /*
     * ============================================================
     * EXISTING FIELD SET
     * ============================================================
     *
     * Field Sets are metadata and cannot normally be created with
     * DML in a test.
     *
     * This dynamically finds an existing Lead field set.
     */
    @IsTest
    static void testGetFieldSetColumnsExistingFieldSet() {

        Schema.DescribeSObjectResult leadDescribe =
            Lead.SObjectType.getDescribe();

        Map<String, Schema.FieldSet> fieldSets =
            leadDescribe.fieldSets.getMap();


        if (!fieldSets.isEmpty()) {

            String fieldSetName =
                new List<String>(fieldSets.keySet())[0];


            Test.startTest();

            List<Map<String, String>> results =
                ZeroClickDashboardController.getFieldSetColumns(
                    fieldSetName
                );

            Test.stopTest();


            Schema.FieldSet fieldSet =
                fieldSets.get(fieldSetName);


            System.assertEquals(
                fieldSet.getFields().size(),
                results.size(),
                'Returned columns should match Field Set field count'
            );


            for (Map<String, String> column : results) {

                System.assertNotEquals(
                    null,
                    column.get('label'),
                    'Label should be populated'
                );

                System.assertNotEquals(
                    null,
                    column.get('fieldName'),
                    'Field API name should be populated'
                );

                System.assertNotEquals(
                    null,
                    column.get('type'),
                    'Field type should be populated'
                );
            }

        } else {

            /*
             * If no Lead field set exists in the target org,
             * there is nothing metadata-driven to test.
             */
            System.assert(
                true,
                'No Lead field sets exist in this org'
            );
        }
    }
}