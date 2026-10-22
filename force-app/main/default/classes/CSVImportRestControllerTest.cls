@IsTest
private class CSVImportRestControllerTest {
    private static void setRequest(String method, String uri, String body) {
        RestContext.request = new RestRequest();
        RestContext.request.requestUri = uri;
        RestContext.request.httpMethod = method;
        if (body != null) RestContext.request.requestBody = Blob.valueOf(body);
        RestContext.response = new RestResponse();
    }

    private static Map<String, Object> responseBody() {
        return (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
    }

    @IsTest
    static void permissionEndpointDoesNotExposeJobData() {
        CSVImportController.bypassImportPermissionCheckForTest = false;
        setRequest('GET', '/services/apexrest/csv-import/permission', null);

        CSVImportRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(
            FeatureManagement.checkPermission('Export_Import_CSV'),
            responseBody().get('canImport')
        );
    }

    @IsTest
    static void importEndpointRejectsUserWithoutPermission() {
        CSVImportController.bypassImportPermissionCheckForTest = false;
        CSVImportController.forceImportPermissionDeniedForTest = true;
        setRequest(
            'POST',
            '/services/apexrest/csv-import/',
            JSON.serialize(new Map<String, String>{ 'csvBody' => 'FirstName,LastName,Company\nAda,Lovelace,Analytical' })
        );

        CSVImportRestController.post();

        System.assertEquals(403, RestContext.response.statusCode);
        System.assert(
            String.valueOf(responseBody().get('message')).contains('permission')
        );
        System.assertEquals(0, [SELECT COUNT() FROM ContentVersion]);
    }

    @IsTest
    static void invalidRoutesAndRequestsReturnUsefulStatusCodes() {
        CSVImportController.bypassImportPermissionCheckForTest = true;
        CSVImportController.forceImportPermissionDeniedForTest = false;

        setRequest('GET', '/services/apexrest/csv-import/jobs/not-an-id', null);
        CSVImportRestController.get();
        System.assertEquals(400, RestContext.response.statusCode);

        setRequest(
            'GET',
            '/services/apexrest/csv-import/jobs/' + UserInfo.getUserId(),
            null
        );
        CSVImportRestController.get();
        System.assertEquals(404, RestContext.response.statusCode);

        setRequest('GET', '/services/apexrest/csv-import/not-a-route', null);
        CSVImportRestController.get();
        System.assertEquals(404, RestContext.response.statusCode);

        setRequest('POST', '/services/apexrest/csv-import/other', '{}');
        CSVImportRestController.post();
        System.assertEquals(404, RestContext.response.statusCode);

        setRequest('POST', '/services/apexrest/csv-import/', '{invalid json');
        CSVImportRestController.post();
        System.assertEquals(400, RestContext.response.statusCode);

        setRequest('POST', '/services/apexrest/csv-import/', '{}');
        CSVImportRestController.post();
        System.assertEquals(400, RestContext.response.statusCode);
    }

    @IsTest
    static void importEndpointDelegatesToExistingBatch() {
        CSVImportController.bypassImportPermissionCheckForTest = true;
        setRequest(
            'POST',
            '/services/apexrest/csv-import/',
            JSON.serialize(new Map<String, String>{ 'csvBody' => 'FirstName,LastName,Company\nAda,Lovelace,Analytical' })
        );

        Test.startTest();
        CSVImportRestController.post();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> result = responseBody();
        Id jobId = (Id) result.get('jobId');
        System.assertNotEquals(null, jobId);
        System.assertEquals(
            'CSVLeadBatch',
            [SELECT ApexClass.Name FROM AsyncApexJob WHERE Id = :jobId].ApexClass.Name
        );
    }

    @IsTest
    static void batchJobHistoryReturnsOnlyRequiredFields() {
        CSVImportController.bypassImportPermissionCheckForTest = true;
        Test.startTest();
        Id jobId = CSVImportController.importCSV('FirstName,LastName,Company\nAda,Lovelace,Analytical');
        Test.stopTest();

        setRequest('GET', '/services/apexrest/csv-import/jobs', null);
        CSVImportRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        List<Object> jobs = (List<Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assert(!jobs.isEmpty());
        Map<String, Object> job = (Map<String, Object>) jobs[0];
        System.assertEquals(String.valueOf(jobId), job.get('jobId'));
        System.assert(job.containsKey('createdByName'));
        System.assert(!job.containsKey('ApexClassId'));

        setRequest('GET', '/services/apexrest/csv-import/jobs/' + String.valueOf(jobId), null);
        CSVImportRestController.get();

        Map<String, Object> status = responseBody();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(String.valueOf(jobId), status.get('jobId'));
        System.assert(status.containsKey('processed'));
    }
}
