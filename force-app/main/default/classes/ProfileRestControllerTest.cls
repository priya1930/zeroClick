@IsTest
private class ProfileRestControllerTest {

    private static void setRequest(String route, Map<String, String> params) {
        RestRequest request = new RestRequest();
        request.requestURI = '/services/apexrest/react/profile/' + route;
        request.httpMethod = 'GET';
        if (params != null) request.params.putAll(params);
        RestContext.request = request;
        RestContext.response = new RestResponse();
    }

    private static Object responseBody() {
        return JSON.deserializeUntyped(RestContext.response.responseBody.toString());
    }

    @IsTest
    static void testStats() {
        setRequest('stats', null);

        ProfileRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> stats = (Map<String, Object>) responseBody();
        System.assert(stats.containsKey('leads'));
        System.assert(stats.containsKey('revenue'));
    }

    @IsTest
    static void testTeam() {
        setRequest('team', new Map<String, String>{ 'managerId' => UserInfo.getUserId() });
        ProfileRestController.get();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assert(responseBody() instanceof List<Object>);

        setRequest('team', null);
        ProfileRestController.get();
        System.assertEquals(200, RestContext.response.statusCode);
        System.assertEquals(0, ((List<Object>) responseBody()).size());

        setRequest('team', new Map<String, String>{ 'managerId' => 'not-an-id' });
        ProfileRestController.get();
        System.assertEquals(400, RestContext.response.statusCode);
    }

    @IsTest
    static void testOrgTree() {
        setRequest('org-tree', null);

        ProfileRestController.get();

        Integer status = RestContext.response.statusCode;
        System.assert(status == 200 || status == 400, 'Unexpected status ' + status);
    }

    @IsTest
    static void testRoleTree() {
        UserRole parent = new UserRole(Name = 'Test Parent Role', DeveloperName = 'Test_Parent_Role_ZC');
        insert parent;
        UserRole child = new UserRole(Name = 'Test Child Role', DeveloperName = 'Test_Child_Role_ZC', ParentRoleId = parent.Id);
        insert child;
        setRequest('role-tree', null);

        ProfileRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) responseBody();
        Map<String, Object> parentNode = findRole((List<Object>) body.get('roots'), parent.Id);
        System.assertNotEquals(null, parentNode, 'Parent role should be a root');
        List<Object> children = (List<Object>) parentNode.get('children');
        System.assertEquals(1, children.size());
        System.assertEquals(String.valueOf(child.Id), ((Map<String, Object>) children[0]).get('id'));
    }

    private static Map<String, Object> findRole(List<Object> nodes, Id roleId) {
        for (Object item : nodes) {
            Map<String, Object> node = (Map<String, Object>) item;
            if (node.get('id') == String.valueOf(roleId)) return node;
        }
        return null;
    }

    @IsTest
    static void testUnknownRoute() {
        setRequest('unknown', null);

        ProfileRestController.get();

        System.assertEquals(404, RestContext.response.statusCode);
    }
}
