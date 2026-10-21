public with sharing class UserButtonAccessController {

    // ============================
    // GET ACCESS (Hierarchy Custom Setting)
    // ============================
    @AuraEnabled(cacheable=true)
    public static Map<String, Boolean> getAccess(Id userId) {

        Map<String, Boolean> result = new Map<String, Boolean>{
            'create'  => false,
            'edit'    => false,
            'delete'  => false,
            'exportCsv' => false,
            'convertLead' => false
        };

        User_Button_Access__c setting =
            User_Button_Access__c.getInstance(userId);

        if (setting != null) {
            result.put('create',  setting.Create_Access__c);
            result.put('edit',    setting.Edit_Access__c);
            result.put('delete',  setting.Delete_Access__c);
            result.put('exportCsv',  setting.Export_Access__c);
            result.put('convertLead', setting.Convert_Access__c);
        }

        return result;
    }

    // ============================
    // UPDATE ACCESS
    // ============================
    // @AuraEnabled
    // public static void updateAccess(
    //     Id userId,
    //     Boolean canCreate,
    //     Boolean canEdit,
    //     Boolean canDelete,
    //     Boolean canExport,
    //     Boolean canConvert
    // ) {

    //     // --- Hierarchy Custom Setting ---
    //     User_Button_Access__c setting =
    //         User_Button_Access__c.getInstance(userId);

    //     if (setting == null) {
    //         setting = new User_Button_Access__c();
    //         setting.SetupOwnerId = userId;
    //     }

    //     setting.Create_Access__c  = canCreate;
    //     setting.Edit_Access__c    = canEdit;
    //     setting.Delete_Access__c  = canDelete;
    //     setting.Export_Access__c  = canExport;
    //     setting.Convert_Access__c = canConvert;

    //     upsert setting;

    //     // --- ONLY real permissions go async ---
    //     assignPermissionsAsync(userId, canCreate, canEdit, canDelete);
    // }
    @AuraEnabled
    public static void updateAccess(
        List<Id> userIds,
        Boolean canCreate,
        Boolean canEdit,
        Boolean canDelete,
        Boolean canExportCsv,
        Boolean canConvertLead
    ) {
        if (userIds == null || userIds.isEmpty()) return;

        List<User_Button_Access__c> settingsToUpsert = new List<User_Button_Access__c>();

        for (Id userId : userIds) {
            User_Button_Access__c setting =
                User_Button_Access__c.getInstance(userId);
		
            System.debug('debug userIds AD 80'+ userIds);
            System.debug('debug setting AD 81'+ setting);
            
            
            if (setting == null) {
                setting = new User_Button_Access__c(
                    SetupOwnerId = userId
                );
            }
            setting.User_Id__c = userId;
            setting.Create_Access__c  = canCreate;
            setting.Edit_Access__c    = canEdit;
            setting.Delete_Access__c  = canDelete;
            setting.Export_Access__c  = canExportCsv;
            setting.Convert_Access__c = canConvertLead;

            settingsToUpsert.add(setting);

            // async real permission sets
            assignPermissionsAsync(userId, canCreate, canEdit, canDelete);
        }

        upsert settingsToUpsert;
    }


    // ============================
    // ASYNC PERMISSION ASSIGNMENT
    // ============================
    @future
    private static void assignPermissionsAsync(
        Id userId,
        Boolean canCreate,
        Boolean canEdit,
        Boolean canDelete
    ) {

        Map<String, Boolean> permissionMap = new Map<String, Boolean>{
            'Create_Access_PermissionSet' => canCreate,
            'Edit_Access_PermissionSet'   => canEdit,
            'Delete_Access_PermissionSet' => canDelete
        };

        // Fetch Permission Sets
        Map<String, Id> psNameToId = new Map<String, Id>();
        for (PermissionSet ps : [
            SELECT Id, Name
            FROM PermissionSet
            WHERE Name IN :permissionMap.keySet()
        ]) {
            psNameToId.put(ps.Name, ps.Id);
        }

        // Existing assignments
        Map<Id, PermissionSetAssignment> existing = new Map<Id, PermissionSetAssignment>();
        for (PermissionSetAssignment psa : [
            SELECT Id, PermissionSetId
            FROM PermissionSetAssignment
            WHERE AssigneeId = :userId
        ]) {
            existing.put(psa.PermissionSetId, psa);
        }

        List<PermissionSetAssignment> toInsert = new List<PermissionSetAssignment>();
        List<PermissionSetAssignment> toDelete = new List<PermissionSetAssignment>();

        for (String psName : permissionMap.keySet()) {

            if (!psNameToId.containsKey(psName)) continue;

            Id psId = psNameToId.get(psName);
            Boolean shouldHave = permissionMap.get(psName);
            Boolean hasAlready = existing.containsKey(psId);

            if (shouldHave && !hasAlready) {
                toInsert.add(new PermissionSetAssignment(
                    AssigneeId = userId,
                    PermissionSetId = psId
                ));
            }

            if (!shouldHave && hasAlready) {
                toDelete.add(existing.get(psId));
            }
        }

        if (!toInsert.isEmpty()) insert toInsert;
        if (!toDelete.isEmpty()) delete toDelete;
    }

    // ============================
    // TEAM MEMBERS
    // ============================
    // @AuraEnabled(cacheable=true)
    // public static List<User> getTeamMembers() {

    //     return [
    //         SELECT Id, Name
    //         FROM User
    //         WHERE IsActive = true
    //         AND ManagerId = :UserInfo.getUserId()
    //         ORDER BY Name
    //     ];
    // }
    public class TeamMemberResponse {
        @AuraEnabled public List<User> users;
        @AuraEnabled public List<String> roles;
        @AuraEnabled public List<String> departments;
    }
        @AuraEnabled(cacheable=true)
    public static TeamMemberResponse getTeamMembersWithFilters() {

        List<User> users = [
            SELECT Id, Name, UserRole.Name, Department
            FROM User
            WHERE IsActive = true
            AND ManagerId = :UserInfo.getUserId()
            ORDER BY Name
        ];

        Set<String> roles = new Set<String>();
        Set<String> depts = new Set<String>();

        for (User u : users) {
            if (u.UserRole != null && String.isNotBlank(u.UserRole.Name)) {
                roles.add(u.UserRole.Name);
            }
            if (String.isNotBlank(u.Department)) {
                depts.add(u.Department);
            }
        }

        TeamMemberResponse res = new TeamMemberResponse();
        res.users = users;
        res.roles = new List<String>(roles);
        res.departments = new List<String>(depts);

        return res;
    }
}