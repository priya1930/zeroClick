@IsTest
private class LeadExportBatchTest {

    /*
     * ============================================================
     * TEST SETUP
     * ============================================================
     */
    @TestSetup
    static void setupData() {

        List<Lead> leads = new List<Lead>();

        leads.add(
            new Lead(
                FirstName = 'Hardik',
                LastName = 'Sharma',
                Company = 'CODM Software',
                Email = 'hardik@test.com',
                Phone = '9999999999',
                Status = 'Open - Not Contacted'
            )
        );

        leads.add(
            new Lead(
                FirstName = 'Rahul',
                LastName = 'Verma',
                Company = 'Test Company',
                Email = 'rahul@test.com',
                Phone = '8888888888',
                Status = 'Open - Not Contacted'
            )
        );

        leads.add(
            new Lead(
                FirstName = 'Aman',
                LastName = 'Singh',
                Company = 'Demo Company',
                Email = 'aman@test.com',
                Status = 'Open - Not Contacted'
            )
        );

        insert leads;
    }


    /*
     * ============================================================
     * COMPLETE BATCH TEST
     * ============================================================
     *
     * Covers:
     *
     * Constructor
     * start()
     * execute()
     * finish()
     * CSV generation
     * ContentVersion generation
     */
    @IsTest
    static void testCompleteBatchExecution() {

        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"FirstName",' +
                    '"label":"First Name"' +
                '},' +
                '{' +
                    '"apiName":"LastName",' +
                    '"label":"Last Name"' +
                '},' +
                '{' +
                    '"apiName":"Company",' +
                    '"label":"Company"' +
                '},' +
                '{' +
                    '"apiName":"Email",' +
                    '"label":"Email"' +
                '}' +
            ']';


        Test.startTest();

        LeadExportBatch batch =
            new LeadExportBatch(
                'Test_Field_Set',
                null,
                LeadExportBatch.testSelectedFieldsJSON
            );

        Database.executeBatch(
            batch,
            200
        );

        Test.stopTest();


        /*
         * Check ContentVersion created by finish()
         */
        List<ContentVersion> versions = [
            SELECT
                Id,
                Title,
                PathOnClient,
                VersionData,
                IsMajorVersion
            FROM ContentVersion
            WHERE Title LIKE 'Lead_Export_%'
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];


        System.assertEquals(
            1,
            versions.size(),
            'A CSV ContentVersion should have been created'
        );


        ContentVersion cv = versions[0];


        System.assert(
            cv.Title.startsWith('Lead_Export_'),
            'Export file should have correct title'
        );


        System.assert(
            cv.PathOnClient.endsWith('.csv'),
            'Export file should be a CSV file'
        );


        /*
         * Convert generated CSV Blob back to String
         */
        String csvContent =
            cv.VersionData.toString();


        System.assertNotEquals(
            null,
            csvContent,
            'CSV content should not be null'
        );


        /*
         * Verify Headers
         */
        System.assert(
            csvContent.contains(
                'First Name,Last Name,Company,Email'
            ),
            'CSV should contain configured headers'
        );


        /*
         * Verify Lead data
         */
        System.assert(
            csvContent.contains('"Hardik"'),
            'CSV should contain Hardik'
        );


        System.assert(
            csvContent.contains('"Sharma"'),
            'CSV should contain Sharma'
        );


        System.assert(
            csvContent.contains('"CODM Software"'),
            'CSV should contain company'
        );


        System.assert(
            csvContent.contains('"hardik@test.com"'),
            'CSV should contain Email'
        );
    }


    /*
     * ============================================================
     * TEST FIELD WITHOUT LABEL
     * ============================================================
     *
     * Your code falls back to API Name when label is blank.
     */
    @IsTest
    static void testBlankLabelUsesApiName() {

        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"FirstName",' +
                    '"label":""' +
                '},' +
                '{' +
                    '"apiName":"Company",' +
                    '"label":null' +
                '}' +
            ']';


        Test.startTest();

        LeadExportBatch batch =
            new LeadExportBatch(
                'Test_Field_Set',
                null,
                null
            );

        Database.executeBatch(
            batch,
            200
        );

        Test.stopTest();


        ContentVersion cv = [
            SELECT
                Id,
                VersionData
            FROM ContentVersion
            WHERE Title LIKE 'Lead_Export_%'
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];


        String csvContent =
            cv.VersionData.toString();


        System.assert(
            csvContent.startsWith(
                'FirstName,Company'
            ),
            'API names should be used when labels are blank'
        );
    }


    /*
     * ============================================================
     * TEST BLANK API NAME
     * ============================================================
     *
     * Covers:
     *
     * if (String.isBlank(apiName)) {
     *     continue;
     * }
     */
    @IsTest
    static void testBlankApiNameSkipped() {

        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"",' +
                    '"label":"Invalid"' +
                '},' +
                '{' +
                    '"apiName":"FirstName",' +
                    '"label":"First Name"' +
                '}' +
            ']';


        Test.startTest();

        LeadExportBatch batch =
            new LeadExportBatch(
                'Test',
                null,
                null
            );

        Database.executeBatch(
            batch,
            200
        );

        Test.stopTest();


        ContentVersion cv = [
            SELECT VersionData
            FROM ContentVersion
            WHERE Title LIKE 'Lead_Export_%'
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];


        String csv =
            cv.VersionData.toString();


        System.assert(
            csv.startsWith('First Name'),
            'Blank API field should be ignored'
        );


        System.assertEquals(
            false,
            csv.startsWith('Invalid'),
            'Blank API field header should not be included'
        );
    }


    /*
     * ============================================================
     * TEST INVALID FIELD
     * ============================================================
     *
     * Covers:
     *
     * if (!leadFields.containsKey(apiName))
     */
    @IsTest
    static void testInvalidLeadField() {

        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"This_Field_Does_Not_Exist__c",' +
                    '"label":"Invalid Field"' +
                '}' +
            ']';


        LeadExportBatch batch =
            new LeadExportBatch(
                'Test',
                null,
                null
            );


        Boolean exceptionThrown = false;


        Test.startTest();

        try {

            batch.start(null);

        } catch (AuraHandledException e) {

            exceptionThrown = true;
        }

        Test.stopTest();


        System.assertEquals(
            true,
            exceptionThrown,
            'Invalid Lead field should throw AuraHandledException'
        );
    }


    /*
     * ============================================================
     * TEST NO SELECTED FIELDS
     * ============================================================
     */
    @IsTest
    static void testNoSelectedFields() {

        /*
         * One object exists but API Name is blank.
         *
         * That means selectedApiNames remains empty.
         */
        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"",' +
                    '"label":"Nothing"' +
                '}' +
            ']';


        LeadExportBatch batch =
            new LeadExportBatch(
                'Test',
                null,
                null
            );


        Boolean exceptionThrown = false;


        Test.startTest();

        try {

            batch.start(null);

        } catch (AuraHandledException e) {

            exceptionThrown = true;
        }

        Test.stopTest();


        System.assertEquals(
            true,
            exceptionThrown,
            'No valid selected fields should throw exception'
        );
    }


    /*
     * ============================================================
     * TEST NULL FIELD VALUES
     * ============================================================
     *
     * Covers:
     *
     * String value =
     *     val != null
     *     ? String.valueOf(val)
     *     : '';
     */
    @IsTest
    static void testNullFieldValue() {

        Lead nullPhoneLead = new Lead(
            FirstName = 'NoPhone',
            LastName = 'Lead',
            Company = 'Null Test Company',
            Status = 'Open - Not Contacted',
            Phone = null
        );

        insert nullPhoneLead;


        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"FirstName",' +
                    '"label":"First Name"' +
                '},' +
                '{' +
                    '"apiName":"Phone",' +
                    '"label":"Phone"' +
                '}' +
            ']';


        Test.startTest();

        LeadExportBatch batch =
            new LeadExportBatch(
                'Test',
                null,
                null
            );

        Database.executeBatch(
            batch,
            200
        );

        Test.stopTest();


        ContentVersion cv = [
            SELECT VersionData
            FROM ContentVersion
            WHERE Title LIKE 'Lead_Export_%'
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];


        String csv =
            cv.VersionData.toString();


        System.assert(
            csv.contains('"NoPhone",""'),
            'Null values should appear as empty quoted values'
        );
    }


    /*
     * ============================================================
     * TEST DOUBLE QUOTE ESCAPING
     * ============================================================
     *
     * Covers:
     *
     * replace('"', '""')
     */
    @IsTest
    static void testCsvQuoteEscaping() {

        Lead quoteLead = new Lead(
            FirstName = 'Quote',
            LastName = 'Test',
            Company = 'Hardik "Test" Company',
            Status = 'Open - Not Contacted'
        );

        insert quoteLead;


        LeadExportBatch.testSelectedFieldsJSON =
            '[' +
                '{' +
                    '"apiName":"Company",' +
                    '"label":"Company"' +
                '}' +
            ']';


        Test.startTest();

        LeadExportBatch batch =
            new LeadExportBatch(
                null,
                null,
                null
            );

        Database.executeBatch(
            batch,
            200
        );

        Test.stopTest();


        ContentVersion cv = [
            SELECT VersionData
            FROM ContentVersion
            WHERE Title LIKE 'Lead_Export_%'
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];


        String csv =
            cv.VersionData.toString();


        System.assert(
            csv.contains(
                '"Hardik ""Test"" Company"'
            ),
            'Double quotes should be escaped correctly in CSV'
        );
    }
}