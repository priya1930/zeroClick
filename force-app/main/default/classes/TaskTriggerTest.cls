@IsTest
private class TaskTriggerTest {

    @TestSetup
    static void setupData() {
        Account acc = new Account(
            Name = 'Test Account'
        );
        insert acc;
    }


    @IsTest
    static void testTaskInsert() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Task t = new Task(
            Subject = 'Test Task Insert',
            Status = 'Not Started',
            Priority = 'Normal',
            WhatId = acc.Id
        );

        Test.startTest();

        insert t;

        Test.stopTest();

        Task insertedTask = [
            SELECT Id,
                   Subject,
                   Status,
                   Priority,
                   WhatId
            FROM Task
            WHERE Id = :t.Id
        ];

        System.assertNotEquals(
            null,
            insertedTask.Id,
            'Task should be inserted successfully.'
        );

        System.assertEquals(
            'Test Task Insert',
            insertedTask.Subject
        );
    }


    @IsTest
    static void testTaskUpdate() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Task t = new Task(
            Subject = 'Task Before Update',
            Status = 'Not Started',
            Priority = 'Normal',
            WhatId = acc.Id
        );

        insert t;

        Test.startTest();

        t.Subject = 'Task After Update';
        t.Status = 'In Progress';
        t.Priority = 'High';

        update t;

        Test.stopTest();

        Task updatedTask = [
            SELECT Id,
                   Subject,
                   Status,
                   Priority
            FROM Task
            WHERE Id = :t.Id
        ];

        System.assertEquals(
            'Task After Update',
            updatedTask.Subject,
            'Task subject should be updated.'
        );

        System.assertEquals(
            'In Progress',
            updatedTask.Status,
            'Task status should be updated.'
        );

        System.assertEquals(
            'High',
            updatedTask.Priority,
            'Task priority should be updated.'
        );
    }


    @IsTest
    static void testTaskDelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Task t = new Task(
            Subject = 'Task Delete',
            Status = 'Not Started',
            Priority = 'Normal',
            WhatId = acc.Id
        );

        insert t;

        Id taskId = t.Id;

        Test.startTest();

        delete t;

        Test.stopTest();

        List<Task> deletedTasks = [
            SELECT Id,
                   IsDeleted
            FROM Task
            WHERE Id = :taskId
            ALL ROWS
        ];

        System.assertEquals(
            1,
            deletedTasks.size(),
            'Deleted Task should exist in recycle bin.'
        );

        System.assertEquals(
            true,
            deletedTasks[0].IsDeleted,
            'Task should be marked as deleted.'
        );
    }


    @IsTest
    static void testTaskUndelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        Task t = new Task(
            Subject = 'Task Undelete',
            Status = 'Not Started',
            Priority = 'Normal',
            WhatId = acc.Id
        );

        insert t;

        Id taskId = t.Id;

        delete t;

        Task deletedTask = [
            SELECT Id
            FROM Task
            WHERE Id = :taskId
            ALL ROWS
        ];

        Test.startTest();

        undelete deletedTask;

        Test.stopTest();

        Task restoredTask = [
            SELECT Id,
                   Subject,
                   IsDeleted
            FROM Task
            WHERE Id = :taskId
        ];

        System.assertEquals(
            false,
            restoredTask.IsDeleted,
            'Task should be restored successfully.'
        );

        System.assertEquals(
            'Task Undelete',
            restoredTask.Subject
        );
    }


    @IsTest
    static void testBulkInsertAndUpdate() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        List<Task> tasks = new List<Task>();

        for (Integer i = 0; i < 10; i++) {
            tasks.add(
                new Task(
                    Subject = 'Bulk Task ' + i,
                    Status = 'Not Started',
                    Priority = 'Normal',
                    WhatId = acc.Id
                )
            );
        }

        Test.startTest();

        insert tasks;

        for (Task t : tasks) {
            t.Status = 'Completed';
            t.Priority = 'High';
        }

        update tasks;

        Test.stopTest();

        Set<Id> taskIds =
            new Map<Id, Task>(tasks).keySet();

        List<Task> updatedTasks = [
            SELECT Id,
                   Status,
                   Priority
            FROM Task
            WHERE Id IN :taskIds
        ];

        System.assertEquals(
            10,
            updatedTasks.size(),
            'All Tasks should be processed.'
        );

        for (Task t : updatedTasks) {
            System.assertEquals(
                'Completed',
                t.Status
            );

            System.assertEquals(
                'High',
                t.Priority
            );
        }
    }


    @IsTest
    static void testBulkDeleteAndUndelete() {

        Account acc = [
            SELECT Id
            FROM Account
            LIMIT 1
        ];

        List<Task> tasks = new List<Task>();

        for (Integer i = 0; i < 5; i++) {
            tasks.add(
                new Task(
                    Subject = 'Delete Task ' + i,
                    Status = 'Not Started',
                    Priority = 'Normal',
                    WhatId = acc.Id
                )
            );
        }

        insert tasks;

        Set<Id> taskIds =
            new Map<Id, Task>(tasks).keySet();

        Test.startTest();

        delete tasks;

        List<Task> deletedTasks = [
            SELECT Id
            FROM Task
            WHERE Id IN :taskIds
            ALL ROWS
        ];

        System.assertEquals(
            5,
            deletedTasks.size(),
            'All Tasks should be deleted.'
        );

        undelete deletedTasks;

        Test.stopTest();

        List<Task> restoredTasks = [
            SELECT Id
            FROM Task
            WHERE Id IN :taskIds
        ];

        System.assertEquals(
            5,
            restoredTasks.size(),
            'All Tasks should be restored.'
        );
    }
}