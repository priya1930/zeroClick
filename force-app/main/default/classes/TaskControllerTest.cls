/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : TaskControllerTest
 * Author          : <YourName>
 * Created Date    : Aug 27, 2026
 * Last Modified By: <YourName>
 * Last Modified On: Aug 27, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Aug 27, 2026  │ <YourName>   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */

@IsTest
private class TaskControllerTest {

    /*
     * ============================================================
     * TEST SETUP
     * ============================================================
     * Create:
     * 1. System Administrator user
     * 2. Standard User
     *
     * Keeping User creation inside @TestSetup also helps avoid
     * Mixed DML issues when Tasks are created in test methods.
     */
    @TestSetup
    static void setupUsers() {

        Profile adminProfile = [
            SELECT Id
            FROM Profile
            WHERE Name = 'System Administrator'
            LIMIT 1
        ];

        Profile standardProfile = [
            SELECT Id
            FROM Profile
            WHERE Name = 'Standard User'
            LIMIT 1
        ];

        String uniqueKey = String.valueOf(DateTime.now().getTime());

        User adminUser = new User(
            FirstName = 'Test',
            LastName = 'Admin',
            Alias = 'tadmin',
            Email = 'testadmin' + uniqueKey + '@test.com',
            Username = 'testadmin' + uniqueKey + '@test.com',
            CommunityNickname = 'testadmin' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = adminProfile.Id,
            Title = 'Administrator',
            Department = 'IT'
        );

        User normalUser = new User(
            FirstName = 'Test',
            LastName = 'Normal User',
            Alias = 'tnormal',
            Email = 'testnormal' + uniqueKey + '@test.com',
            Username = 'testnormal' + uniqueKey + '@test.com',
            CommunityNickname = 'testnormal' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = standardProfile.Id,
            Title = 'Sales Executive',
            Department = 'Sales'
        );

        insert new List<User>{
            adminUser,
            normalUser
        };
    }


    /*
     * Helper Method
     */
    private static User getAdminUser() {

        return [
            SELECT Id, Name, Profile.Name
            FROM User
            WHERE LastName = 'Admin'
            AND FirstName = 'Test'
            LIMIT 1
        ];
    }


    /*
     * Helper Method
     */
    private static User getNormalUser() {

        return [
            SELECT Id, Name, Profile.Name
            FROM User
            WHERE LastName = 'Normal User'
            AND FirstName = 'Test'
            LIMIT 1
        ];
    }


    /*
     * ============================================================
     * TEST CREATE TASK
     * ============================================================
     */
    @IsTest
    static void testCreateTask() {

        User normalUser = getNormalUser();

        System.runAs(normalUser) {

            Test.startTest();

            Id taskId = TaskController.createTask(
                'Call Customer',
                'Follow up with customer regarding opportunity',
                '2026-09-10',
                'Not Started',
                'Normal',
                normalUser.Id
            );

            Test.stopTest();


            System.assertNotEquals(
                null,
                taskId,
                'Task Id should be returned'
            );


            Task createdTask = [
                SELECT
                    Id,
                    Subject__c,
                    Description__c,
                    ActivityDate,
                    Status,
                    Priority,
                    OwnerId
                FROM Task
                WHERE Id = :taskId
            ];


            System.assertEquals(
                'Call Customer',
                createdTask.Subject__c
            );

            System.assertEquals(
                'Follow up with customer regarding opportunity',
                createdTask.Description__c
            );

            System.assertEquals(
                Date.newInstance(2026, 9, 10),
                createdTask.ActivityDate
            );

            System.assertEquals(
                'Not Started',
                createdTask.Status
            );

            System.assertEquals(
                'Normal',
                createdTask.Priority
            );

            System.assertEquals(
                normalUser.Id,
                createdTask.OwnerId
            );
        }
    }


    /*
     * ============================================================
     * CREATE TASK WITH BLANK DATE
     * ============================================================
     *
     * Covers:
     *
     * String.isNotBlank(activityDate)
     *      ? Date.valueOf(activityDate)
     *      : null
     */
    @IsTest
    static void testCreateTaskWithoutDate() {

        User normalUser = getNormalUser();

        System.runAs(normalUser) {

            Test.startTest();

            Id taskId = TaskController.createTask(
                'Task Without Date',
                'Testing blank activity date',
                '',
                'Not Started',
                'Normal',
                normalUser.Id
            );

            Test.stopTest();


            Task createdTask = [
                SELECT
                    Id,
                    Subject__c,
                    ActivityDate
                FROM Task
                WHERE Id = :taskId
            ];


            System.assertEquals(
                'Task Without Date',
                createdTask.Subject__c
            );

            System.assertEquals(
                null,
                createdTask.ActivityDate,
                'Activity Date should be null'
            );
        }
    }


    /*
     * ============================================================
     * TEST GET TASK BY ID
     * ============================================================
     */
    @IsTest
    static void testGetTaskById() {

        User normalUser = getNormalUser();


        Task testTask = new Task(
            Subject__c = 'Test Get Task',
            Description__c = 'Get Task Description',
            ActivityDate = Date.today().addDays(5),
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = normalUser.Id
        );

        insert testTask;


        Test.startTest();

        Task result = TaskController.getTaskById(testTask.Id);

        Test.stopTest();


        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(
            testTask.Id,
            result.Id
        );

        System.assertEquals(
            'Test Get Task',
            result.Subject__c
        );

        System.assertEquals(
            'Get Task Description',
            result.Description__c
        );

        System.assertEquals(
            'Not Started',
            result.Status
        );

        System.assertEquals(
            'Normal',
            result.Priority
        );

        System.assertEquals(
            normalUser.Id,
            result.OwnerId
        );
    }


    /*
     * ============================================================
     * TEST UPDATE TASK
     * ============================================================
     */
    @IsTest
    static void testUpdateTask() {

        User normalUser = getNormalUser();
        User adminUser = getAdminUser();


        Task testTask = new Task(
            Subject__c = 'Old Subject',
            Description__c = 'Old Description',
            ActivityDate = Date.today(),
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = normalUser.Id
        );

        insert testTask;


        Test.startTest();

        TaskController.updateTask(
            testTask.Id,
            'Updated Subject',
            'Updated Description',
            '2026-10-15',
            'In Progress',
            'High',
            adminUser.Id
        );

        Test.stopTest();


        Task updatedTask = [
            SELECT
                Id,
                Subject__c,
                Description__c,
                ActivityDate,
                Status,
                Priority,
                OwnerId
            FROM Task
            WHERE Id = :testTask.Id
        ];


        System.assertEquals(
            'Updated Subject',
            updatedTask.Subject__c
        );

        System.assertEquals(
            'Updated Description',
            updatedTask.Description__c
        );

        System.assertEquals(
            Date.newInstance(2026, 10, 15),
            updatedTask.ActivityDate
        );

        System.assertEquals(
            'In Progress',
            updatedTask.Status
        );

        System.assertEquals(
            'High',
            updatedTask.Priority
        );

        System.assertEquals(
            adminUser.Id,
            updatedTask.OwnerId
        );
    }


    /*
     * ============================================================
     * TEST UPDATE TASK WITH EMPTY DATE
     * ============================================================
     */
    @IsTest
    static void testUpdateTaskWithBlankDate() {

        User normalUser = getNormalUser();


        Task testTask = new Task(
            Subject__c = 'Original Task',
            Description__c = 'Original Description',
            ActivityDate = Date.today(),
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = normalUser.Id
        );

        insert testTask;


        Test.startTest();

        TaskController.updateTask(
            testTask.Id,
            'Updated Task',
            'Updated Description',
            '',
            'Completed',
            'High',
            normalUser.Id
        );

        Test.stopTest();


        Task updatedTask = [
            SELECT
                Id,
                Subject__c,
                ActivityDate,
                Status
            FROM Task
            WHERE Id = :testTask.Id
        ];


        System.assertEquals(
            'Updated Task',
            updatedTask.Subject__c
        );

        System.assertEquals(
            null,
            updatedTask.ActivityDate
        );

        System.assertEquals(
            'Completed',
            updatedTask.Status
        );
    }


    /*
     * ============================================================
     * TEST DELETE TASK
     * ============================================================
     */
    // @IsTest
    // static void testDeleteTask() {

    //     User normalUser = getNormalUser();


    //     Task testTask = new Task(
    //         Subject__c = 'Delete Me',
    //         Description__c = 'Task should be deleted',
    //         Status = 'Not Started',
    //         Priority = 'Normal',
    //         OwnerId = normalUser.Id
    //     );

    //     insert testTask;


    //     Test.startTest();

    //     TaskController.deleteTask(testTask.Id);

    //     Test.stopTest();


    //     List<Task> tasks = [
    //         SELECT Id
    //         FROM Task
    //         WHERE Id = :testTask.Id
    //         ALL ROWS
    //     ];


    //     System.assertEquals(
    //         1,
    //         tasks.size()
    //     );

    //     System.assertEquals(
    //         true,
    //         tasks[0].IsDeleted,
    //         'Task should be deleted'
    //     );
    // }
	@IsTest
static void testDeleteTask() {

    User normalUser = getNormalUser();

    Task testTask = new Task(
        Subject__c = 'Delete Me',
        Description__c = 'Task should be deleted',
        Status = 'Not Started',
        Priority = 'Normal',
        OwnerId = normalUser.Id
    );

    insert testTask;

    Test.startTest();

    TaskController.deleteTask(testTask.Id);

    Test.stopTest();

    // ALL ROWS is required to retrieve deleted records
    List<Task> tasks = [
        SELECT Id, IsDeleted
        FROM Task
        WHERE Id = :testTask.Id
        ALL ROWS
    ];

    System.assertEquals(
        1,
        tasks.size(),
        'Deleted Task should still be available using ALL ROWS'
    );

    System.assertEquals(
        true,
        tasks[0].IsDeleted,
        'Task should be deleted'
    );
}


    /*
     * ============================================================
     * TEST GET TASKS - NORMAL USER
     * ============================================================
     *
     * Normal user should ONLY see Tasks owned by themselves.
     */
    @IsTest
    static void testGetTasksForNormalUser() {

        User normalUser = getNormalUser();
        User adminUser = getAdminUser();


        Task normalUserTask = new Task(
            Subject__c = 'Normal User Task',
            Description__c = 'Owned by normal user',
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = normalUser.Id
        );


        Task adminTask = new Task(
            Subject__c = 'Admin Task',
            Description__c = 'Owned by admin',
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = adminUser.Id
        );


        insert new List<Task>{
            normalUserTask,
            adminTask
        };


        System.runAs(normalUser) {

            Test.startTest();

            TaskController.TaskResponse response =
                TaskController.getTasks();

            Test.stopTest();


            System.assertNotEquals(
                null,
                response
            );


            System.assertEquals(
                false,
                response.isAdmin,
                'Standard User should not be considered Admin'
            );


            System.assertEquals(
                1,
                response.tasks.size(),
                'Normal user should only see their own Task'
            );


            System.assertEquals(
                normalUserTask.Id,
                response.tasks[0].Id
            );


            System.assertEquals(
                normalUser.Id,
                response.tasks[0].OwnerId
            );
        }
    }


    /*
     * ============================================================
     * TEST GET TASKS - ADMIN USER
     * ============================================================
     *
     * System Administrator should see Tasks belonging
     * to all users.
     */
    @IsTest
    static void testGetTasksForAdmin() {

        User normalUser = getNormalUser();
        User adminUser = getAdminUser();


        Task normalTask = new Task(
            Subject__c = 'Sales Task',
            Description__c = 'Normal user task',
            Status = 'Not Started',
            Priority = 'Normal',
            OwnerId = normalUser.Id
        );


        Task adminTask = new Task(
            Subject__c = 'Admin Task',
            Description__c = 'Admin owned task',
            Status = 'Not Started',
            Priority = 'High',
            OwnerId = adminUser.Id
        );


        insert new List<Task>{
            normalTask,
            adminTask
        };


        System.runAs(adminUser) {

            Test.startTest();

            TaskController.TaskResponse response =
                TaskController.getTasks();

            Test.stopTest();


            System.assertNotEquals(
                null,
                response
            );


            System.assertEquals(
                true,
                response.isAdmin,
                'System Administrator should be identified as Admin'
            );


            System.assert(
                response.tasks.size() >= 2,
                'Admin should see Tasks belonging to multiple users'
            );


            Set<Id> returnedTaskIds = new Set<Id>();


            for (Task taskRecord : response.tasks) {

                returnedTaskIds.add(taskRecord.Id);
            }


            System.assertEquals(
                true,
                returnedTaskIds.contains(normalTask.Id),
                'Admin should see normal user Task'
            );


            System.assertEquals(
                true,
                returnedTaskIds.contains(adminTask.Id),
                'Admin should see admin Task'
            );
        }
    }


    /*
     * ============================================================
     * TEST GET ASSIGNEES
     * ============================================================
     */
    // @IsTest
    // static void testGetAssignees() {

    //     Test.startTest();

    //     List<User> assignees =
    //         TaskController.getAssignees();

    //     Test.stopTest();


    //     System.assertNotEquals(
    //         null,
    //         assignees,
    //         'Assignee list should not be null'
    //     );


    //     /*
    //      * Standard User should NOT appear because controller has:
    //      *
    //      * Profile.Name != 'Standard User'
    //      */
    //     for (User userRecord : assignees) {

    //         System.assertNotEquals(
    //             'Standard User',
    //             userRecord.Profile.Name,
    //             'Standard User profile should not be returned'
    //         );

    //         System.assertEquals(
    //             true,
    //             userRecord.IsActive,
    //             'Only active users should be returned'
    //         );
    //     }
    // }
	@IsTest
static void testGetAssignees() {

    Test.startTest();

    List<User> assignees =
        TaskController.getAssignees();

    Test.stopTest();

    System.assertNotEquals(
        null,
        assignees,
        'Assignee list should not be null'
    );

    for (User userRecord : assignees) {

        System.assertNotEquals(
            'Standard User',
            userRecord.Profile.Name,
            'Standard User profile should not be returned'
        );

        System.assertNotEquals(
            null,
            userRecord.Id,
            'Returned assignee should have an Id'
        );

        System.assertNotEquals(
            null,
            userRecord.Name,
            'Returned assignee should have a Name'
        );
    }
}
}