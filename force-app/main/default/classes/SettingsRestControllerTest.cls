@IsTest
private class SettingsRestControllerTest {

    private static void setRequest(String route, String method, Object body) {
        RestRequest request = new RestRequest();
        request.requestURI = '/services/apexrest/react/settings/' + route;
        request.httpMethod = method;
        if (body != null) request.requestBody = Blob.valueOf(JSON.serialize(body));
        RestContext.request = request;
        RestContext.response = new RestResponse();
    }

    private static Map<String, Object> responseBody() {
        return (Map<String, Object>) JSON.deserializeUntyped(RestContext.response.responseBody.toString());
    }

    @IsTest
    static void testGetTeamMembers() {
        setRequest('team-members', 'GET', null);

        Test.startTest();
        SettingsRestController.get();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = responseBody();
        System.assert(body.containsKey('users'));
        System.assert(body.containsKey('roles'));
        System.assert(body.containsKey('departments'));
    }

    @IsTest
    static void testGetAccess() {
        setRequest('access/' + UserInfo.getUserId(), 'GET', null);

        Test.startTest();
        SettingsRestController.get();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        System.assert(responseBody().containsKey('create'));
    }

    @IsTest
    static void testGetFields() {
        setRequest('fields', 'GET', null);

        Test.startTest();
        SettingsRestController.get();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = responseBody();
        System.assert(body.containsKey('fields'));
        System.assert(body.containsKey('selected'));
    }

    @IsTest
    static void testUnknownGetRoute() {
        setRequest('unknown', 'GET', null);

        SettingsRestController.get();

        System.assertEquals(404, RestContext.response.statusCode);
    }

    @IsTest
    static void testUpdateAccess() {
        setRequest('access', 'POST', new Map<String, Object>{
            'userIds' => new List<Id>{ UserInfo.getUserId() },
            'canCreate' => true,
            'canEdit' => true,
            'canDelete' => false,
            'canExportCsv' => true,
            'canConvertLead' => false
        });

        Test.startTest();
        SettingsRestController.post();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        User_Button_Access__c setting = User_Button_Access__c.getInstance(UserInfo.getUserId());
        System.assertEquals(true, setting.Create_Access__c);
        System.assertEquals(false, setting.Delete_Access__c);
    }

    @IsTest
    static void testUpdateAccessRequiresUsers() {
        setRequest('access', 'POST', new Map<String, Object>{ 'userIds' => new List<Id>() });

        SettingsRestController.post();

        System.assertEquals(400, RestContext.response.statusCode);
    }

    @IsTest
    static void testSaveFields() {
        setRequest('fields', 'POST', new Map<String, Object>{
            'selectedFields' => new List<Object>{
                new Map<String, String>{ 'apiName' => 'Name', 'label' => 'Name' },
                new Map<String, String>{ 'apiName' => 'Company', 'label' => 'Company' }
            }
        });

        Test.startTest();
        SettingsRestController.post();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
    }

    @IsTest
    static void testSaveFieldsRejectsTooMany() {
        List<Object> fields = new List<Object>();
        for (Integer i = 0; i < 11; i++) {
            fields.add(new Map<String, String>{ 'apiName' => 'Field' + i, 'label' => 'Field ' + i });
        }
        setRequest('fields', 'POST', new Map<String, Object>{ 'selectedFields' => fields });

        SettingsRestController.post();

        System.assertEquals(400, RestContext.response.statusCode);
    }

    @IsTest
    static void testUnknownPostRoute() {
        setRequest('unknown', 'POST', new Map<String, Object>());

        SettingsRestController.post();

        System.assertEquals(404, RestContext.response.statusCode);
    }
}
