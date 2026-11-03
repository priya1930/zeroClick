@RestResource(urlMapping='/react/profile/*')
global with sharing class ProfileRestController {

    @HttpGet
    global static void get() {
        String route = getRoute();

        try {
            if (route == 'stats') {
                respond(200, SalesAgentProfileController.getLoggedInAgentStats());
                return;
            }
            if (route == 'team') {
                String managerId = RestContext.request.params.get('managerId');
                respond(200, SalesAgentProfileController.getTeamMembers(
                    String.isBlank(managerId) ? null : (Id) managerId
                ));
                return;
            }
            if (route == 'org-tree') {
                respond(200, OrganizationChartController.getOrgTree());
                return;
            }
            if (route == 'role-tree') {
                respond(200, buildRoleTree());
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Profile route.' });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    public class RoleUser {
        public String id;
        public String name;
        public String title;
    }

    public class RoleNode {
        public String id;
        public String name;
        public List<RoleUser> users = new List<RoleUser>();
        public List<RoleNode> children = new List<RoleNode>();
    }

    // Salesforce role hierarchy (UserRole.ParentRoleId), with each role's active users.
    @TestVisible
    private static Map<String, Object> buildRoleTree() {
        List<UserRole> roles = [
            SELECT Id, Name, ParentRoleId
            FROM UserRole
            WHERE PortalType = 'None'
            ORDER BY Name
            LIMIT 2000
        ];
        Map<Id, RoleNode> nodes = new Map<Id, RoleNode>();
        for (UserRole role : roles) {
            RoleNode node = new RoleNode();
            node.id = role.Id;
            node.name = role.Name;
            nodes.put(role.Id, node);
        }

        for (User u : [
            SELECT Id, Name, Title, UserRoleId
            FROM User
            WHERE IsActive = true AND UserType = 'Standard' AND UserRoleId != null
            ORDER BY Name
            LIMIT 5000
        ]) {
            RoleNode node = nodes.get(u.UserRoleId);
            if (node == null) continue;
            RoleUser member = new RoleUser();
            member.id = u.Id;
            member.name = u.Name;
            member.title = u.Title;
            node.users.add(member);
        }

        List<RoleNode> roots = new List<RoleNode>();
        for (UserRole role : roles) {
            RoleNode node = nodes.get(role.Id);
            if (role.ParentRoleId != null && nodes.containsKey(role.ParentRoleId)) {
                nodes.get(role.ParentRoleId).children.add(node);
            } else {
                roots.add(node);
            }
        }

        return new Map<String, Object>{
            'roots' => roots,
            'currentUserRoleId' => UserInfo.getUserRoleId()
        };
    }

    private static String getRoute() {
        String requestUri = RestContext.request == null ? '' : RestContext.request.requestURI;
        String marker = '/react/profile';
        Integer markerIndex = requestUri.indexOf(marker);
        if (markerIndex < 0) return '';
        String route = requestUri.substring(markerIndex + marker.length());
        Integer queryIndex = route.indexOf('?');
        if (queryIndex >= 0) route = route.substring(0, queryIndex);
        return route.startsWith('/') ? route.substring(1) : route;
    }

    private static void respond(Integer statusCode, Object payload) {
        if (RestContext.response == null) RestContext.response = new RestResponse();
        RestContext.response.statusCode = statusCode;
        RestContext.response.addHeader('Content-Type', 'application/json; charset=UTF-8');
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(payload));
    }
}
