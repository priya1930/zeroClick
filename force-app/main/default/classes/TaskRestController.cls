
@RestResource(urlMapping='/react/tasks/*')
global with sharing class TaskRestController {


    global class TaskResponse {
        public List<Task> tasks;
        public Boolean isAdmin;

        public TaskResponse(List<Task> tasks, Boolean isAdmin) {
            this.tasks = tasks;
            this.isAdmin = isAdmin;
        }
    }

    @HttpGet
    global static void getData() {
        String route = getRoute();

        if (route == 'users') {
            respond(200, getUsersInternal());
            return;
        }
        if (String.isNotBlank(route)) {
            try {
                respond(200, getTaskByIdInternal((Id) route));
            } catch (Exception invalidTaskId) {
                respond(400, new Map<String, String>{ 'message' => 'A valid task ID is required.' });
            }
            return;
        }

        User currentUser = [
            SELECT Id, Profile.Name
            FROM User
            WHERE Id = :UserInfo.getUserId()
        ];

        Boolean isAdmin =
            currentUser.Profile.Name == 'System Administrator';

        List<Task> tasks;

        if (isAdmin) {
            tasks = [
                SELECT Id, Subject__c, Description__c, ActivityDate,
                       Status, Priority, AssignTo__c, Owner.Name, OwnerId
                FROM Task
                ORDER BY CreatedDate DESC
                LIMIT 100
            ];
        } else {
            tasks = [
                SELECT Id, Subject__c, Description__c, ActivityDate,
                       Status, Priority, AssignTo__c, Owner.Name, OwnerId
                FROM Task
                WHERE OwnerId = :UserInfo.getUserId()
                ORDER BY CreatedDate DESC
                LIMIT 100
            ];
        }

        respond(200, new TaskResponse(tasks, isAdmin));
    }

    
    private static List<User> getUsersInternal() {
        return [
            SELECT Id, Name, Profile.Name, Title, Department, IsActive
            FROM User
            WHERE IsActive = true
            ORDER BY Name
            LIMIT 200
        ];
    }

    @HttpPost
    global static Id createTask() {
        Map<String, Object> body =
            (Map<String, Object>) JSON.deserializeUntyped(
                RestContext.request.requestBody.toString()
            );

        Task t = new Task(
            Subject__c = (String) body.get('subject'),
            Description__c = (String) body.get('description'),
            ActivityDate = String.isNotBlank((String) body.get('activityDate'))
                ? Date.valueOf((String) body.get('activityDate'))
                : null,
            Status = (String) body.get('status'),
            Priority = (String) body.get('priority'),
            OwnerId = String.isBlank((String) body.get('assignTo'))
                ? UserInfo.getUserId()
                : (Id) body.get('assignTo')
        );

        insert t;
        return t.Id;
    }

    @HttpPatch
    global static void updateTask() {
        Map<String, Object> body =
            (Map<String, Object>) JSON.deserializeUntyped(
                RestContext.request.requestBody.toString()
            );

        Id taskId = (Id) body.get('taskId');

        Task t = [
            SELECT Id
            FROM Task
            WHERE Id = :taskId
            LIMIT 1
        ];

        if (body.containsKey('subject')) {
            t.Subject__c = (String) body.get('subject');
        }
        if (body.containsKey('description')) {
            t.Description__c = (String) body.get('description');
        }
        if (body.containsKey('activityDate')) {
            String activityDate = (String) body.get('activityDate');
            t.ActivityDate = String.isNotBlank(activityDate)
                ? Date.valueOf(activityDate)
                : null;
        }
        if (body.containsKey('status')) {
            t.Status = (String) body.get('status');
        }
        if (body.containsKey('priority')) {
            t.Priority = (String) body.get('priority');
        }
        if (body.containsKey('assignTo')) {
            t.OwnerId = String.isBlank((String) body.get('assignTo'))
                ? UserInfo.getUserId()
                : (Id) body.get('assignTo');
        }

        update t;
    }

    @HttpDelete
    global static void deleteTask() {
        String taskId = RestContext.request.params.get('taskId');
        if (String.isBlank(taskId)) {
            taskId = getRoute();
        }

        if (String.isBlank(taskId)) {
            throw new AuraHandledException('taskId is required.');
        }

        Task t = [
            SELECT Id
            FROM Task
            WHERE Id = :((Id) taskId)
            LIMIT 1
        ];

        delete t;
    }

    private static Task getTaskByIdInternal(Id taskId) {
        return [
            SELECT Id, Subject__c, Description__c, ActivityDate,
                   Status, Priority, AssignTo__c, OwnerId, Owner.Name
            FROM Task
            WHERE Id = :taskId
            LIMIT 1
        ];
    }

    private static String getRoute() {
        String requestUri = RestContext.request == null ? '' : RestContext.request.requestURI;
        String marker = '/react/tasks';
        Integer markerIndex = requestUri.indexOf(marker);
        if (markerIndex < 0) return '';
        String route = requestUri.substring(markerIndex + marker.length());
        return route.startsWith('/') ? route.substring(1) : route;
    }

    private static void respond(Integer statusCode, Object payload) {
        if (RestContext.response == null) RestContext.response = new RestResponse();
        RestContext.response.statusCode = statusCode;
        RestContext.response.addHeader('Content-Type', 'application/json; charset=UTF-8');
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(payload));
    }
}
