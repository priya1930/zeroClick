/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : TaskControllerTest
 * Author          : Hardik Sharma
 * Created Date    : Aug 27, 2026
 * Last Modified By: Hardik Sharma
 * Last Modified On: Aug 27, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Aug 27, 2026  │ Hardik Sharma   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */

public with sharing class TaskController {

    // ── READ TASKS ────────────────────────────

    public class TaskResponse {
        @AuraEnabled public List<Task> tasks;
        @AuraEnabled public Boolean isAdmin;
    }

    @AuraEnabled(cacheable=true)
    public static TaskResponse getTasks() {

        User currentUser = [
            SELECT Id, Profile.Name
            FROM User
            WHERE Id = :UserInfo.getUserId()
        ];

        Boolean isAdmin = currentUser.Profile.Name == 'System Administrator';

        List<Task> taskList;

        if (isAdmin) {
            taskList = [
                SELECT
                    Id,
                    Subject__c,
                    Description__c,
                    ActivityDate,
                    Status,
                    Priority,
                    AssignTo__c,
                    Owner.Name,
                    OwnerId
                FROM Task
                ORDER BY CreatedDate DESC
                LIMIT 100
            ];
        } else {
            taskList = [
                SELECT
                    Id,
                    Subject__c,
                    Description__c,
                    ActivityDate,
                    Status,
                    Priority,
                    AssignTo__c,
                    Owner.Name,
                    OwnerId
                FROM Task
                WHERE OwnerId = :UserInfo.getUserId()
                ORDER BY CreatedDate DESC
                LIMIT 100
            ];
        }

        TaskResponse response = new TaskResponse();
        response.tasks = taskList;
        response.isAdmin = isAdmin;

        return response;
    }
    
    

    // ── GET USERS FOR ASSIGNEE GRID ───────────
    @AuraEnabled(cacheable=true)
    public static List<User> getAssignees() {
        return [
            SELECT Id, Name, Profile.Name, Title, Department
            FROM User
            WHERE Profile.Name != 'Standard User'
            AND Profile.Name != null
            AND IsActive = true
            ORDER BY Name
            LIMIT 50
        ];
    }

    // ── CREATE TASK ───────────────────────────
    @AuraEnabled
    public static Id createTask(
        String subject,
        String description,
        String activityDate,
        String status,
        String priority,
        Id assignTo
    ) {
        Task t = new Task(
            subject__c = subject,
            description__c = description,
            ActivityDate = String.isNotBlank(activityDate)
                ? Date.valueOf(activityDate)
                : null,
            Status = status,
            Priority = priority,
            OwnerId = assignTo
        );

        insert t;
        return t.Id;
    }

    // ── UPDATE TASK ───────────────────────────
    @AuraEnabled
    public static void updateTask(
        Id taskId,
        String subject,
        String description,
        String activityDate,
        String status,
        String priority,
        Id assignTo
    ) {
        Task t = [
            SELECT Id
            FROM Task
            WHERE Id = :taskId
            LIMIT 1
        ];

        t.subject__c = subject;
        t.description__c = description;
        t.ActivityDate = String.isNotBlank(activityDate)
            ? Date.valueOf(activityDate)
            : null;
        t.Status = status;
        t.Priority = priority;
        t.OwnerId = assignTo;

        update t;
    }

    // ── DELETE TASK ───────────────────────────
    @AuraEnabled
    public static void deleteTask(Id taskId) {
        Task t = [
            SELECT Id
            FROM Task
            WHERE Id = :taskId
            LIMIT 1
        ];

        delete t;
    }

    // ── GET SINGLE TASK (FOR EDIT FORM) ───────
    @AuraEnabled(cacheable=true)
    public static Task getTaskById(Id taskId) {
        return [
            SELECT
                Id,
                subject__c,
                description__c,
                ActivityDate,
                Status,
                Priority,
                AssignTo__c,
            OwnerId
            FROM Task
            WHERE Id = :taskId
            LIMIT 1
        ];
    }
}