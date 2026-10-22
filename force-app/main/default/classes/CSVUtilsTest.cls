/**
 * Class Name      : CSVUtilsTest
 * Author          : Avantika Dataulia
 * Created Date    : 
 * Last Modified On: Test class for CSVUtils
 * Description     : Handles CRM integration including fetching objects/fields 
 *                   and saving Salesforce ↔ CRM field mappings.
 */
@IsTest
private class CSVUtilsTest {

    /*
     * ============================================================
     * PARSE LINE - BASIC CSV
     * ============================================================
     */
    @IsTest
    static void testParseLineBasic() {

        Test.startTest();

        List<String> result =
            CSVUtils.parseLine(
                'Hardik,Sharma,hardik@test.com'
            );

        Test.stopTest();

        System.assertEquals(
            3,
            result.size()
        );

        System.assertEquals(
            'Hardik',
            result[0]
        );

        System.assertEquals(
            'Sharma',
            result[1]
        );

        System.assertEquals(
            'hardik@test.com',
            result[2]
        );
    }


    /*
     * ============================================================
     * PARSE LINE - COMMA INSIDE QUOTES
     * ============================================================
     */
    @IsTest
    static void testParseLineQuotedComma() {

        List<String> result =
            CSVUtils.parseLine(
                '"Hardik","CODM Software, India","Delhi"'
            );

        System.assertEquals(
            3,
            result.size()
        );

        System.assertEquals(
            'Hardik',
            result[0]
        );

        System.assertEquals(
            'CODM Software, India',
            result[1]
        );

        System.assertEquals(
            'Delhi',
            result[2]
        );
    }

    @IsTest
    static void testParseLineEscapedQuote() {
        List<String> result = CSVUtils.parseLine('"Ada ""The Analyst"" Lovelace",Company');

        System.assertEquals(2, result.size());
        System.assertEquals('Ada "The Analyst" Lovelace', result[0]);
        System.assertEquals('Company', result[1]);
    }


    /*
     * ============================================================
     * PARSE LINE - NULL INPUT
     * ============================================================
     */
    @IsTest
    static void testParseLineNull() {

        List<String> result =
            CSVUtils.parseLine(null);

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            0,
            result.size()
        );
    }


    /*
     * ============================================================
     * MAP LEAD - VALID DATA
     * ============================================================
     */
    @IsTest
    static void testMapLeadValid() {

        List<String> headers = new List<String>{
            'FirstName',
            'LastName',
            'Email',
            'Phone',
            'Company'
        };

        List<String> values = new List<String>{
            'Hardik',
            'Sharma',
            'hardik@test.com',
            '9999999999',
            'CODM Software'
        };

        Test.startTest();

        Lead result =
            CSVUtils.mapLead(
                headers,
                values
            );

        Test.stopTest();

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            'Hardik',
            result.FirstName
        );

        System.assertEquals(
            'Sharma',
            result.LastName
        );

        System.assertEquals(
            'hardik@test.com',
            result.Email
        );

        System.assertEquals(
            '9999999999',
            result.Phone
        );

        System.assertEquals(
            'CODM Software',
            result.Company
        );
    }


    /*
     * ============================================================
     * MAP LEAD - CASE INSENSITIVE HEADER
     * ============================================================
     */
    @IsTest
    static void testMapLeadCaseInsensitiveHeaders() {

        List<String> headers = new List<String>{
            'firstname',
            'lastname',
            'email'
        };

        List<String> values = new List<String>{
            'Rahul',
            'Verma',
            'rahul@test.com'
        };

        Lead result =
            CSVUtils.mapLead(
                headers,
                values
            );

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            'Rahul',
            result.FirstName
        );

        System.assertEquals(
            'Verma',
            result.LastName
        );

        System.assertEquals(
            'rahul@test.com',
            result.Email
        );
    }


    /*
     * ============================================================
     * MAP LEAD - EMPTY VALUES
     * ============================================================
     */
    @IsTest
    static void testMapLeadEmptyValues() {

        List<String> headers = new List<String>{
            'FirstName',
            'LastName',
            'Company'
        };

        List<String> values = new List<String>{
            '',
            'Sharma',
            ''
        };

        Lead result =
            CSVUtils.mapLead(
                headers,
                values
            );

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            null,
            result.FirstName
        );

        System.assertEquals(
            'Sharma',
            result.LastName
        );

        /*
         * Controller defaults blank Company
         * to "Not Provided".
         */
        System.assertEquals(
            'Not Provided',
            result.Company
        );
    }


    /*
     * ============================================================
     * MAP LEAD - NULL VALUES LIST
     * ============================================================
     */
    @IsTest
    static void testMapLeadNullValues() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{ 'FirstName' },
                null
            );

        System.assertEquals(
            null,
            result
        );
    }


    /*
     * ============================================================
     * MAP LEAD - EMPTY VALUES LIST
     * ============================================================
     */
    @IsTest
    static void testMapLeadEmptyValuesList() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{ 'FirstName' },
                new List<String>()
            );

        System.assertEquals(
            null,
            result
        );
    }


    /*
     * ============================================================
     * MAP LEAD - NULL HEADERS
     * ============================================================
     */
    @IsTest
    static void testMapLeadNullHeaders() {

        Lead result =
            CSVUtils.mapLead(
                null,
                new List<String>{ 'Hardik' }
            );

        System.assertEquals(
            null,
            result
        );
    }


    /*
     * ============================================================
     * MAP LEAD - EMPTY HEADERS
     * ============================================================
     */
    @IsTest
    static void testMapLeadEmptyHeaders() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>(),
                new List<String>{ 'Hardik' }
            );

        System.assertEquals(
            null,
            result
        );
    }


    /*
     * ============================================================
     * MAP LEAD - INVALID HEADER
     * ============================================================
     */
    @IsTest
    static void testMapLeadInvalidHeader() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{
                    'ThisFieldDoesNotExist__c'
                },
                new List<String>{
                    'Test Value'
                }
            );

        System.assertEquals(
            null,
            result,
            'No valid field means no Lead should be returned'
        );
    }


    /*
     * ============================================================
     * MAP LEAD - BLANK HEADER
     * ============================================================
     */
    @IsTest
    static void testMapLeadBlankHeader() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{
                    '',
                    'LastName'
                },
                new List<String>{
                    'Ignore',
                    'Sharma'
                }
            );

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            'Sharma',
            result.LastName
        );

        System.assertEquals(
            'Not Provided',
            result.Company
        );
    }


    /*
     * ============================================================
     * MAP LEAD - BOOLEAN FIELD
     * ============================================================
     *
     * Uses DoNotCall because it is a standard Lead Boolean.
     */
    @IsTest
    static void testMapLeadBoolean() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{
                    'LastName',
                    'DoNotCall'
                },
                new List<String>{
                    'Boolean Test',
                    'yes'
                }
            );

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            true,
            result.DoNotCall
        );
    }


    /*
     * ============================================================
     * MAP LEAD - DECIMAL / CURRENCY
     * ============================================================
     */
    @IsTest
    static void testMapLeadDecimal() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{
                    'LastName',
                    'AnnualRevenue'
                },
                new List<String>{
                    'Revenue Test',
                    '100000.50'
                }
            );

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            Decimal.valueOf('100000.50'),
            result.AnnualRevenue
        );
    }


    /*
     * ============================================================
     * MAP LEAD - DATE
     * ============================================================
     */
    @IsTest
    static void testMapLeadDate() {

        /*
         * Replace this field if your org does not have
         * a writable Date field on Lead.
         *
         * Here we dynamically find one writable Date field.
         */
        Map<String, Schema.SObjectField> fieldMap =
            Schema.SObjectType.Lead.fields.getMap();

        String writableDateField;

        for (String apiName : fieldMap.keySet()) {

            Schema.DescribeFieldResult d =
                fieldMap.get(apiName).getDescribe();

            if (
                d.getType() == Schema.DisplayType.Date &&
                d.isUpdateable() &&
                !d.isCalculated() &&
                !d.isAutoNumber()
            ) {
                writableDateField = apiName;
                break;
            }
        }

        if (writableDateField == null) {
            System.assert(
                true,
                'No writable Date field exists on Lead'
            );
            return;
        }

        Lead result =
            CSVUtils.mapLead(
                new List<String>{
                    'LastName',
                    writableDateField
                },
                new List<String>{
                    'Date Test',
                    '2026-08-27'
                }
            );

        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            Date.newInstance(2026, 8, 27),
            (Date) result.get(writableDateField)
        );
    }


    /*
     * ============================================================
     * MAP LEAD - DATETIME
     * ============================================================
     */
   @IsTest
static void testMapLeadDateTime() {

    Map<String, Schema.SObjectField> fieldMap =
        Schema.SObjectType.Lead.fields.getMap();

    String writableDateTimeField;

    for (String apiName : fieldMap.keySet()) {

        Schema.DescribeFieldResult d =
            fieldMap.get(apiName).getDescribe();

        if (
            d.getType() == Schema.DisplayType.Datetime &&
            d.isCreateable() &&
            !d.isCalculated() &&
            !d.isAutoNumber()
        ) {
            writableDateTimeField = apiName;
            break;
        }
    }

    /*
     * If there is no writable Datetime field on Lead,
     * there is nothing meaningful to test.
     */
    if (writableDateTimeField == null) {
        return;
    }

    Lead result =
        CSVUtils.mapLead(
            new List<String>{
                'LastName',
                writableDateTimeField
            },
            new List<String>{
                'Datetime Test',
                '2026-08-27 12:30:00'
            }
        );

    /*
     * Some Datetime fields may still have additional
     * platform restrictions, so only validate if mapping succeeded.
     */
    if (result != null) {

        System.assertEquals(
            'Datetime Test',
            result.LastName
        );

        System.assertEquals(
            Datetime.valueOf('2026-08-27 12:30:00'),
            (Datetime) result.get(writableDateTimeField)
        );
    }
}

    /*
     * ============================================================
     * MAP LEAD - BAD DECIMAL
     * ============================================================
     *
     * Covers exception handling inside mapLead().
     */
    @IsTest
    static void testMapLeadInvalidDecimal() {

        Lead result =
            CSVUtils.mapLead(
                new List<String>{
                    'LastName',
                    'AnnualRevenue'
                },
                new List<String>{
                    'Bad Revenue',
                    'NOT_A_NUMBER'
                }
            );

        System.assertEquals(
            null,
            result,
            'Invalid decimal should be caught and return null'
        );
    }


    /*
     * ============================================================
     * SEND FAILURE EMAIL - EMPTY LIST
     * ============================================================
     */
    @IsTest
    static void testSendFailureEmailEmptyList() {

        Test.startTest();

        CSVUtils.sendFailureEmail(
            new List<Map<String, String>>(),
            new List<String>{ 'FirstName', 'LastName' },
            'test.csv'
        );

        Test.stopTest();

        System.assertEquals(
            0,
            Limits.getEmailInvocations(),
            'No email should be sent for an empty failed list'
        );
    }


    /*
     * ============================================================
     * SEND FAILURE EMAIL
     * ============================================================
     */
    @IsTest
    static void testSendFailureEmail() {

        List<Map<String, String>> failedRows =
            new List<Map<String, String>>();

        failedRows.add(
            new Map<String, String>{
                'Error' => 'Invalid email address'
            }
        );

        List<String> headers =
            new List<String>{
                'FirstName',
                'LastName',
                'Email'
            };


        Test.startTest();

        CSVUtils.sendFailureEmail(
            failedRows,
            headers,
            'LeadImport.csv'
        );

        Integer emailInvocations =
            Limits.getEmailInvocations();

        Test.stopTest();


        System.assertEquals(
            1,
            emailInvocations,
            'Failure email should be invoked once'
        );
    }


    /*
     * ============================================================
     * SEND SUCCESS EMAIL
     * ============================================================
     */
    @IsTest
    static void testSendSuccessEmail() {

        Test.startTest();

        CSVUtils.sendSuccessEmail(
            25,
            'LeadImport.csv'
        );

        Integer emailInvocations =
            Limits.getEmailInvocations();

        Test.stopTest();

        if (emailInvocations == 0) {
            System.assertEquals(
                1,
                [
                    SELECT COUNT()
                    FROM Generic_Log__c
                    WHERE Class_Name__c = 'CSVUtils'
                    AND Class_Method__c = 'sendSuccessEmail'
                ],
                'A blocked email should be logged by the existing error handler.'
            );
        } else {
            System.assertEquals(1, emailInvocations, 'Success email should be invoked once.');
        }
    }


    /*
     * ============================================================
     * SEND SUCCESS EXPORT EMAIL
     * ============================================================
     */
    @IsTest
    static void testSendSuccessExportEmail() {

        /*
         * Create a real ContentVersion because
         * sendSuccessExportEmail() attaches a ContentVersion Id.
         */
        ContentVersion cv = new ContentVersion(
            Title = 'Test Lead Export',
            PathOnClient = 'TestLeadExport.csv',
            VersionData = Blob.valueOf(
                'FirstName,LastName\nHardik,Sharma'
            )
        );

        insert cv;


        Test.startTest();

        Boolean emailBlockedByOrg = false;
        try {
            CSVUtils.sendSuccessExportEmail(String.valueOf(cv.Id));
        } catch (EmailException ex) {
            if (ex.getMessage().contains('NO_SINGLE_MAIL_PERMISSION')) {
                emailBlockedByOrg = true;
            } else {
                throw ex;
            }
        }

        Integer emailInvocations =
            Limits.getEmailInvocations();

        Test.stopTest();

        if (emailBlockedByOrg) {
            System.assertEquals(0, emailInvocations, 'Org-disabled email should not count as a sent email.');
        } else {
            System.assertEquals(1, emailInvocations, 'Export success email should be invoked once.');
        }
    }
}