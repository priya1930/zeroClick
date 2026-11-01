@RestResource(urlMapping='/react/settings/*')
global with sharing class SettingsRestController {
    private static final String LEAD_FIELD_SET = 'zeroClickDashboardFields';

    @HttpGet
    global static void get() {
        String route = getRoute();

        try {
            if (route == 'team-members') {
                respond(200, getTeamMembers());
                return;
            }

            List<String> parts = route.split('/');
            if (parts.size() == 2 && parts[0] == 'access') {
                respond(200, UserButtonAccessController.getAccess((Id) parts[1]));
                return;
            }

            if (route == 'fields') {
                String saved = LeadController.getSavedSelectedFields(UserInfo.getUserId());
                respond(200, new Map<String, Object>{
                    'fields' => LeadController.getLeadFieldSetFields(LEAD_FIELD_SET),
                    'selected' => String.isBlank(saved) ? new List<Object>() : JSON.deserializeUntyped(saved)
                });
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Settings route.' });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    @HttpPost
    global static void post() {
        String route = getRoute();

        try {
            Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
                RestContext.request.requestBody.toString()
            );

            if (route == 'access') {
                List<Id> userIds = new List<Id>();
                for (Object value : (List<Object>) body.get('userIds')) {
                    userIds.add((Id) String.valueOf(value));
                }
                if (userIds.isEmpty()) {
                    respond(400, new Map<String, String>{ 'message' => 'Select at least one team member.' });
                    return;
                }

                UserButtonAccessController.updateAccess(
                    userIds,
                    isTrue(body.get('canCreate')),
                    isTrue(body.get('canEdit')),
                    isTrue(body.get('canDelete')),
                    isTrue(body.get('canExportCsv')),
                    isTrue(body.get('canConvertLead'))
                );
                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            if (route == 'fields') {
                List<Object> selectedFields = (List<Object>) body.get('selectedFields');
                if (selectedFields == null || selectedFields.size() > 10) {
                    respond(400, new Map<String, String>{ 'message' => 'You can save only up to 10 fields.' });
                    return;
                }

                MetadataUtil.saveSelectedFields(JSON.serialize(selectedFields));
                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Settings route.' });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    private static Map<String, Object> getTeamMembers() {
        UserButtonAccessController.TeamMemberResponse data =
            UserButtonAccessController.getTeamMembersWithFilters();

        List<Map<String, String>> users = new List<Map<String, String>>();
        for (User u : data.users) {
            users.add(new Map<String, String>{
                'id' => u.Id,
                'name' => u.Name,
                'role' => u.UserRole == null ? null : u.UserRole.Name,
                'department' => u.Department
            });
        }

        return new Map<String, Object>{
            'users' => users,
            'roles' => data.roles,
            'departments' => data.departments
        };
    }

    private static Boolean isTrue(Object value) {
        return value != null && (Boolean) value;
    }

    private static String getRoute() {
        String requestUri = RestContext.request == null ? '' : RestContext.request.requestURI;
        String marker = '/react/settings';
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
