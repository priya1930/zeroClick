@IsTest
private class TaskRestControllerTest {

    private static final String BASE_URI = '/services/apexrest/react/tasks';

    private static void setRequest(String method, String path, String body) {
        RestRequest request = new RestRequest();
        request.requestURI = BASE_URI + path;
        request.httpMethod = method;
        if (body != null) {
            request.requestBody = Blob.valueOf(body);
        }
        RestContext.request = request;
        RestContext.response = new RestResponse();
    }

    private static Object responseBody() {
        return JSON.deserializeUntyped(RestContext.response.responseBody.toString());
    }

    private static Map<String, Object> responseMap() {
        return (Map<String, Object>) responseBody();
    }

    private static User createUser(String key, String profileName) {
        List<Profile> profiles = [SELECT Id FROM Profile WHERE Name = :profileName LIMIT 1];
        Assert.isFalse(profiles.isEmpty(), 'Profile "' + profileName + '" is required by this test');

        User newUser = new User(
            FirstName = 'Task',
            LastName = 'Rest ' + key,
            Alias = ('tr' + key).left(8),
            Email = 'taskrest' + key + '@taskrest.test',
            Username = 'taskrest' + key + System.currentTimeMillis() + '@taskrest.test',
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = profiles[0].Id
        );
            System.runAs(new User(Id = UserInfo.getUserId())) {
            insert newUser;
        }
        return newUser;
    }

    private static Task newTask(String subject, Id ownerId) {
        return new Task(
            Subject__c = subject,
            Description__c = subject + ' description',
            ActivityDate = Date.today().addDays(3),
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = ownerId
        );
    }

    private static Object fieldValue(Map<String, Object> record, String fieldName) {
        for (String key : record.keySet()) {
            if (key.equalsIgnoreCase(fieldName)) {
                return record.get(key);
            }
        }
        return null;
    }

    private static Set<String> subjectsInResponse() {
        Set<String> subjects = new Set<String>();
        for (Object row : (List<Object>) responseMap().get('tasks')) {
            subjects.add((String) fieldValue((Map<String, Object>) row, 'Subject__c'));
        }
        return subjects;
    }

    
    @IsTest
    static void adminSeesEveryTask() {
        User admin = createUser('admin', 'System Administrator');
        User rep = createUser('rep', 'Standard User');
        insert new List<Task>{ newTask('Admin task', admin.Id), newTask('Rep task', rep.Id) };

        System.runAs(admin) {
            setRequest('GET', '', null);
            Test.startTest();
            TaskRestController.getData();
            Test.stopTest();
        }

        Assert.areEqual(200, RestContext.response.statusCode);
        Assert.areEqual(true, responseMap().get('isAdmin'));
        Assert.areEqual(
            new Set<String>{ 'Admin task', 'Rep task' },
            subjectsInResponse(),
            'An administrator should see tasks owned by everyone'
        );
    }

    @IsTest
    static void nonAdminSeesOnlyTheirOwnTasks() {
        User rep = createUser('own', 'Standard User');
        User otherRep = createUser('other', 'Standard User');
        insert new List<Task>{ newTask('My task', rep.Id), newTask('Someone else task', otherRep.Id) };

        System.runAs(rep) {
            setRequest('GET', '/', null);
            Test.startTest();
            TaskRestController.getData();
            Test.stopTest();
        }

        Assert.areEqual(200, RestContext.response.statusCode);
        Assert.areEqual(false, responseMap().get('isAdmin'));
        Assert.areEqual(
            new Set<String>{ 'My task' },
            subjectsInResponse(),
            'A non-admin should only see tasks they own'
        );
    }

    // ------------------------------------------------------------------ GET users / by ID

    @IsTest
    static void getUsersReturnsActiveUsersOnly() {
        User activeUser = createUser('active', 'Standard User');
        User inactiveUser = createUser('inactive', 'Standard User');
        System.runAs(new User(Id = UserInfo.getUserId())) {
            inactiveUser.IsActive = false;
            update inactiveUser;
        }

        setRequest('GET', '/users', null);
        Test.startTest();
        TaskRestController.getData();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode);
        Set<String> userIds = new Set<String>();
        for (Object row : (List<Object>) responseBody()) {
            Map<String, Object> user = (Map<String, Object>) row;
            Assert.areEqual(true, user.get('IsActive'), 'Only active users should be returned');
            userIds.add((String) user.get('Id'));
        }
        Assert.isTrue(userIds.contains(activeUser.Id), 'The active user should be listed');
        Assert.isFalse(userIds.contains(inactiveUser.Id), 'The inactive user should not be listed');
    }

    @IsTest
    static void getByIdReturnsTheTask() {
        Task task = newTask('Find me', UserInfo.getUserId());
        insert task;

        setRequest('GET', '/' + task.Id, null);
        Test.startTest();
        TaskRestController.getData();
        Test.stopTest();

        Assert.areEqual(200, RestContext.response.statusCode);
        Map<String, Object> result = responseMap();
        Assert.areEqual(String.valueOf(task.Id), result.get('Id'));
        Assert.areEqual('Find me', fieldValue(result, 'Subject__c'));
        Assert.areEqual('Normal', result.get('Priority'));
    }

    @IsTest
    static void getByInvalidIdReturns400() {
        setRequest('GET', '/not-an-id', null);
        Test.startTest();
        TaskRestController.getData();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.areEqual('A valid task ID is required.', responseMap().get('message'));
    }

    @IsTest
    static void getByUnknownIdReturns400() {
        Task task = newTask('Deleted', UserInfo.getUserId());
        insert task;
        delete task;

        setRequest('GET', '/' + task.Id, null);
        RestContext.response = null;
        Test.startTest();
        TaskRestController.getData();
        Test.stopTest();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.areEqual(
            'application/json; charset=UTF-8',
            RestContext.response.headers.get('Content-Type')
        );
    }

    @IsTest
    static void createTaskAssignedToAnotherUser() {
        User rep = createUser('assignee', 'Standard User');
        Date dueDate = Date.today().addDays(7);

        setRequest('POST', '', JSON.serialize(new Map<String, Object>{
            'subject' => 'Call the customer',
            'description' => 'Follow up on the proposal',
            'activityDate' => String.valueOf(dueDate),
            'status' => 'In Progress',
            'priority' => 'High',
            'assignTo' => rep.Id
        }));
        Test.startTest();
        Id taskId = TaskRestController.createTask();
        Test.stopTest();

        Task created = [
            SELECT Subject__c, Description__c, ActivityDate, Status, Priority, OwnerId
            FROM Task WHERE Id = :taskId
        ];
        Assert.areEqual('Call the customer', created.Subject__c);
        Assert.areEqual('Follow up on the proposal', created.Description__c);
        Assert.areEqual(dueDate, created.ActivityDate);
        Assert.areEqual('In Progress', created.Status);
        Assert.areEqual('High', created.Priority);
        Assert.areEqual(rep.Id, created.OwnerId, 'The task should be owned by the assignee');
    }

    @IsTest
    static void createTaskWithoutAssigneeOrDateDefaultsToCurrentUser() {
        setRequest('POST', '', JSON.serialize(new Map<String, Object>{
            'subject' => 'Quick note',
            'status' => 'Not Started',
            'priority' => 'Normal',
            'activityDate' => '',
            'assignTo' => ''
        }));
        Test.startTest();
        Id taskId = TaskRestController.createTask();
        Test.stopTest();

        Task created = [SELECT OwnerId, ActivityDate FROM Task WHERE Id = :taskId];
        Assert.areEqual(UserInfo.getUserId(), created.OwnerId, 'A task with no assignee belongs to the creator');
        Assert.isNull(created.ActivityDate, 'A blank date should be saved as empty');
    }

    @IsTest
    static void updateTaskChangesEverySentField() {
        User rep = createUser('newowner', 'Standard User');
        Task task = newTask('Old subject', UserInfo.getUserId());
        insert task;
        Date newDate = Date.today().addDays(10);

        setRequest('PATCH', '', JSON.serialize(new Map<String, Object>{
            'taskId' => task.Id,
            'subject' => 'New subject',
            'description' => 'New description',
            'activityDate' => String.valueOf(newDate),
            'status' => 'Completed',
            'priority' => 'High',
            'assignTo' => rep.Id
        }));
        Test.startTest();
        TaskRestController.updateTask();
        Test.stopTest();

        Task updated = [
            SELECT Subject__c, Description__c, ActivityDate, Status, Priority, OwnerId
            FROM Task WHERE Id = :task.Id
        ];
        Assert.areEqual('New subject', updated.Subject__c);
        Assert.areEqual('New description', updated.Description__c);
        Assert.areEqual(newDate, updated.ActivityDate);
        Assert.areEqual('Completed', updated.Status);
        Assert.areEqual('High', updated.Priority);
        Assert.areEqual(rep.Id, updated.OwnerId);
    }

    @IsTest
    static void updateTaskLeavesUnsentFieldsAlone() {
        User rep = createUser('keepowner', 'Standard User');
        Task task = newTask('Keep subject', rep.Id);
        insert task;

        setRequest('PATCH', '', JSON.serialize(new Map<String, Object>{
            'taskId' => task.Id,
            'status' => 'Completed',
            'activityDate' => '',
            'assignTo' => ''
        }));
        Test.startTest();
        TaskRestController.updateTask();
        Test.stopTest();

        Task updated = [
            SELECT Subject__c, Description__c, ActivityDate, Status, Priority, OwnerId
            FROM Task WHERE Id = :task.Id
        ];
        Assert.areEqual('Completed', updated.Status);
        Assert.areEqual('Keep subject', updated.Subject__c, 'Subject was not sent, so it should not change');
        Assert.areEqual('Keep subject description', updated.Description__c);
        Assert.areEqual('Normal', updated.Priority);
        Assert.isNull(updated.ActivityDate, 'A blank date clears the due date');
        Assert.areEqual(UserInfo.getUserId(), updated.OwnerId, 'A blank assignee reassigns the task to the current user');
    }

    @IsTest
    static void deleteTaskByQueryParameter() {
        Task task = newTask('Delete by param', UserInfo.getUserId());
        insert task;

        setRequest('DELETE', '', null);
        RestContext.request.addParameter('taskId', task.Id);
        Test.startTest();
        TaskRestController.deleteTask();
        Test.stopTest();

        Assert.areEqual(0, [SELECT COUNT() FROM Task WHERE Id = :task.Id]);
    }

    @IsTest
    static void deleteTaskByRoute() {
        Task keep = newTask('Keep me', UserInfo.getUserId());
        Task remove = newTask('Delete by route', UserInfo.getUserId());
        insert new List<Task>{ keep, remove };

        setRequest('DELETE', '/' + remove.Id, null);
        Test.startTest();
        TaskRestController.deleteTask();
        Test.stopTest();

        Assert.areEqual(0, [SELECT COUNT() FROM Task WHERE Id = :remove.Id], 'The task should be deleted');
        Assert.areEqual(1, [SELECT COUNT() FROM Task WHERE Id = :keep.Id], 'Other tasks should remain');
    }

    @IsTest
    static void deleteWithoutTaskIdThrows() {
        setRequest('DELETE', '', null);
        RestContext.request.requestURI = '/services/apexrest/somewhere/else';

        Test.startTest();
        try {
            TaskRestController.deleteTask();
            Assert.fail('Deleting without a task ID should throw');
        } catch (AuraHandledException error) {
            Assert.isTrue(true, 'Expected AuraHandledException');
        }
        Test.stopTest();
    }
}
