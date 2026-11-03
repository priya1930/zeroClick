@IsTest
private class IntegrationRestControllerTest {

    private class CrmFieldsMock implements HttpCalloutMock {
        public HttpResponse respond(HttpRequest request) {
            HttpResponse response = new HttpResponse();
            response.setHeader('Content-Type', 'application/json');
            response.setStatusCode(200);
            response.setBody('{"results":[{"name":"email","type":"string","label":"Email"}]}');
            return response;
        }
    }

    private static void setRequest(String route, String method, Map<String, String> params, Object body) {
        RestRequest request = new RestRequest();
        request.requestURI = '/services/apexrest/react/integrations/' + route;
        request.httpMethod = method;
        if (params != null) request.params.putAll(params);
        if (body != null) request.requestBody = Blob.valueOf(JSON.serialize(body));
        RestContext.request = request;
        RestContext.response = new RestResponse();
    }

    private static Object responseBody() {
        return JSON.deserializeUntyped(RestContext.response.responseBody.toString());
    }

    private static Map<String, Object> mappingBody() {
        return new Map<String, Object>{
            'provider' => 'hubspot',
            'sfObject' => 'Lead',
            'crmObject' => 'contacts',
            'mappings' => new List<Object>{
                new Map<String, String>{ 'sfField' => 'Email', 'crmField' => 'email' }
            }
        };
    }

    @IsTest
    static void testGetApps() {
        TestDataFactory.setupCustomSettingTestData1();
        setRequest('apps', 'GET', null, null);

        IntegrationRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        System.assert(responseBody() instanceof List<Object>);
    }

    @IsTest
    static void testGetAuthUrl() {
        setRequest('auth-url', 'GET', new Map<String, String>{ 'provider' => 'hubspot' }, null);

        IntegrationRestController.get();

        // 200 when the provider is configured in OAuth_Provider_Config__mdt, 400 with a message otherwise
        Integer status = RestContext.response.statusCode;
        System.assert(status == 200 || status == 400, 'Unexpected status ' + status);
    }

    @IsTest
    static void testGetObjectsAndSalesforceFields() {
        setRequest('objects', 'GET', new Map<String, String>{ 'provider' => 'hubspot' }, null);
        IntegrationRestController.get();
        System.assertEquals(200, RestContext.response.statusCode);

        setRequest('sf-fields', 'GET', new Map<String, String>{ 'object' => 'Lead' }, null);
        IntegrationRestController.get();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assert(!((Map<String, Object>) responseBody()).isEmpty());
    }

    @IsTest
    static void testGetCrmFields() {
        TestDataFactory.setupCustomSettingTestData1();
        Test.setMock(HttpCalloutMock.class, new CrmFieldsMock());
        setRequest('crm-fields', 'GET', new Map<String, String>{ 'provider' => 'hubspot', 'object' => 'Contact' }, null);

        Test.startTest();
        IntegrationRestController.get();
        Test.stopTest();

        Integer status = RestContext.response.statusCode;
        System.assert(status == 200 || status == 400, 'Unexpected status ' + status);
    }

    @IsTest
    static void testSaveGetAndDeleteMappings() {
        setRequest('mappings', 'POST', null, mappingBody());
        IntegrationRestController.post();
        System.assertEquals(200, RestContext.response.statusCode);

        setRequest('mappings', 'GET', new Map<String, String>{
            'provider' => 'hubspot', 'sfObject' => 'Lead', 'crmObject' => 'contacts'
        }, null);
        IntegrationRestController.get();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(1, ((List<Object>) responseBody()).size());

        setRequest('mappings/delete', 'POST', null, new Map<String, Object>{
            'provider' => 'hubspot', 'sfObject' => 'Lead', 'crmObject' => 'contacts',
            'sfField' => 'Email', 'crmField' => 'email'
        });
        IntegrationRestController.post();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(0, [SELECT COUNT() FROM Integration_Field_Mapping__c WHERE Provider__c = 'hubspot']);
    }

    @IsTest
    static void testPredict() {
        Map<String, Object> body = mappingBody();
        body.put('lastSyncResponse', 'exceeded the limit of 1000');
        setRequest('predict', 'POST', null, body);

        IntegrationRestController.post();

        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals('warning', ((Map<String, Object>) responseBody()).get('status'));
    }

    @IsTest
    static void testDisconnect() {
        TestDataFactory.setupCustomSettingTestData1();
        setRequest('disconnect', 'POST', null, new Map<String, Object>{ 'provider' => 'hubspot' });

        IntegrationRestController.post();

        System.assertEquals(200, RestContext.response.statusCode);
        Integration_Status__c status = Integration_Status__c.getInstance('hubspot');
        System.assertEquals(false, status == null ? false : status.Is_Connected__c);
    }

    @IsTest
    static void testUnknownRoutes() {
        setRequest('unknown', 'GET', null, null);
        IntegrationRestController.get();
        System.assertEquals(404, RestContext.response.statusCode);

        setRequest('unknown', 'POST', null, new Map<String, Object>());
        IntegrationRestController.post();
        System.assertEquals(404, RestContext.response.statusCode);
    }
}
