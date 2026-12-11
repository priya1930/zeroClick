
@IsTest
private class CSVImportRestControllerTest {

    private static final String BASE_URI = '/services/apexrest/csv-import';
    private static final String SAMPLE_CSV = 'FirstName,LastName,Company\nAda,Lovelace,Analytical';
    private static final String NO_PERMISSION_MESSAGE =
        'You don\'t have permission to upload lead data. Please contact your manager.';

    // ------------------------------------------------------------------ helpers

    private static void setRequest(String method, String path, String body) {
        RestContext.request = new RestRequest();
        RestContext.request.requestUri = BASE_URI + path;
        RestContext.request.httpMethod = method;
        if (body != null) RestContext.request.requestBody = Blob.valueOf(body);
        RestContext.response = new RestResponse();
    }

    private static Map<String, Object> responseBody() {
        return (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
    }

    private static void allowImport() {
        CSVImportController.bypassImportPermissionCheckForTest = true;
        CSVImportController.forceImportPermissionDeniedForTest = false;
    }

    private static void denyImport() {
        CSVImportController.bypassImportPermissionCheckForTest = false;
        CSVImportController.forceImportPermissionDeniedForTest = true;
    }

    private static String importBody(String csv) {
        return JSON.serialize(new Map<String, String>{ 'csvBody' => csv });
    }

    // ------------------------------------------------------------------ GET permission

    @IsTest
    static void permissionEndpointReturnsCanImportForTheReactPage() {
        allowImport();
        setRequest('GET', '/permission', null);

        CSVImportRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = responseBody();
        // WorkspacePages.tsx reads response.canImport, so the key name matters.
        System.assertEquals(true, body.get('canImport'), 'Response must use the canImport key');
        System.assertEquals(1, body.size(), 'The permission check must not expose any other data');
    }

    @IsTest
    static void permissionEndpointReportsNoAccess() {
        denyImport();
        setRequest('GET', '/permission', null);

        CSVImportRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(false, responseBody().get('canImport'));
    }

    // ------------------------------------------------------------------ GET jobs

    @IsTest
    static void jobsEndpointRejectsUserWithoutPermission() {
        denyImport();
        setRequest('GET', '/jobs', null);

        CSVImportRestController.get();

        System.assertEquals(403, RestContext.response.statusCode);
        System.assertEquals(NO_PERMISSION_MESSAGE, responseBody().get('message'));
    }

    @IsTest
    static void batchJobHistoryReturnsOnlyRequiredFields() {
        allowImport();
        Test.startTest();
        Id jobId = CSVImportController.importCSV(SAMPLE_CSV);
        Test.stopTest();

        setRequest('GET', '/jobs', null);
        CSVImportRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        List<Object> jobs = (List<Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assert(!jobs.isEmpty());
        Map<String, Object> job = (Map<String, Object>) jobs[0];
        System.assertEquals(String.valueOf(jobId), job.get('jobId'));
        System.assert(job.containsKey('createdByName'));
        System.assert(!job.containsKey('ApexClassId'), 'Raw AsyncApexJob fields must not be exposed');

        setRequest('GET', '/jobs/' + String.valueOf(jobId), null);
        CSVImportRestController.get();

        Map<String, Object> status = responseBody();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(String.valueOf(jobId), status.get('jobId'));
        System.assert(status.containsKey('processed'));
    }

    @IsTest
    static void jobStatusWithInvalidIdReturns400() {
        allowImport();
        setRequest('GET', '/jobs/not-an-id', null);

        CSVImportRestController.get();

        System.assertEquals(400, RestContext.response.statusCode);
        System.assertEquals('A valid batch job ID is required.', responseBody().get('message'));
    }

    @IsTest
    static void jobStatusForAnotherIdReturns404() {
        allowImport();
        // A valid ID that is not a CSV import job.
        setRequest('GET', '/jobs/' + UserInfo.getUserId(), null);

        CSVImportRestController.get();

        System.assertEquals(404, RestContext.response.statusCode);
        System.assertEquals('CSV import job was not found.', responseBody().get('message'));
    }

    @IsTest
    static void unknownGetRouteReturns404() {
        allowImport();
        setRequest('GET', '/not-a-route', null);

        CSVImportRestController.get();

        System.assertEquals(404, RestContext.response.statusCode);
        System.assertEquals('CSV import endpoint was not found.', responseBody().get('message'));
    }

    // ------------------------------------------------------------------ POST import

    @IsTest
    static void importEndpointDelegatesToExistingBatch() {
        allowImport();
        setRequest('POST', '/', importBody(SAMPLE_CSV));

        Test.startTest();
        CSVImportRestController.post();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Id jobId = (Id) responseBody().get('jobId');
        System.assertNotEquals(null, jobId);
        System.assertEquals(
            'CSVLeadBatch',
            [SELECT ApexClass.Name FROM AsyncApexJob WHERE Id = :jobId].ApexClass.Name
        );
    }

    @IsTest
    static void importEndpointRejectsUserWithoutPermission() {
        denyImport();
        setRequest('POST', '/', importBody(SAMPLE_CSV));

        CSVImportRestController.post();

        System.assertEquals(403, RestContext.response.statusCode);
        System.assertEquals(NO_PERMISSION_MESSAGE, responseBody().get('message'));
        System.assertEquals(0, [SELECT COUNT() FROM ContentVersion], 'No file should be saved');
    }

    @IsTest
    static void importToUnknownRouteReturns404() {
        allowImport();
        setRequest('POST', '/other', '{}');

        CSVImportRestController.post();

        System.assertEquals(404, RestContext.response.statusCode);
        System.assertEquals('CSV import endpoint was not found.', responseBody().get('message'));
    }

    @IsTest
    static void importWithInvalidJsonReturns400() {
        allowImport();
        setRequest('POST', '/', '{invalid json');

        CSVImportRestController.post();

        System.assertEquals(400, RestContext.response.statusCode);
        System.assertEquals('The CSV import request must contain valid JSON.', responseBody().get('message'));
    }

    @IsTest
    static void importWithEmptyCsvReturns400() {
        allowImport();
        setRequest('POST', '/', '{}');

        CSVImportRestController.post();

        System.assertEquals(400, RestContext.response.statusCode);
        System.assertEquals('CSV is empty.', responseBody().get('message'));
        System.assertEquals(0, [SELECT COUNT() FROM ContentVersion], 'No file should be saved');
    }

    @IsTest
    static void importOverRowLimitReturns400() {
        allowImport();
        // Header plus 50,001 data rows: one over the limit.
        String csv = 'LastName\n' + 'x\n'.repeat(50001);
        setRequest('POST', '/', importBody(csv));

        CSVImportRestController.post();

        System.assertEquals(400, RestContext.response.statusCode);
        System.assertEquals('You can upload upto 50,000 records.', responseBody().get('message'));
        System.assertEquals(0, [SELECT COUNT() FROM ContentVersion], 'No file should be saved');
    }
}
