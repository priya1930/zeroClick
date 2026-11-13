@IsTest
private class UserButtonAccessControllerTest {

    /*
     * ============================================================
     * TEST SETUP
     * ============================================================
     */
    @TestSetup
    static void setupData() {

        Profile p = [
            SELECT Id
            FROM Profile
            WHERE Id = :UserInfo.getProfileId()
            LIMIT 1
        ];

        String uniqueKey = String.valueOf(DateTime.now().getTime());

        User managerUser = new User(
            FirstName = 'Test',
            LastName = 'Manager',
            Alias = 'tmanager',
            Email = 'manager' + uniqueKey + '@test.com',
            Username = 'manager' + uniqueKey + '@test.com',
            CommunityNickname = 'manager' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            Department = 'Sales'
        );

        insert managerUser;


        UserRole salesRole = new UserRole(
            Name = 'Test Sales Role ' + uniqueKey
        );

        insert salesRole;


        User user1 = new User(
            FirstName = 'Test',
            LastName = 'User One',
            Alias = 'tuser1',
            Email = 'user1' + uniqueKey + '@test.com',
            Username = 'user1' + uniqueKey + '@test.com',
            CommunityNickname = 'user1' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            ManagerId = managerUser.Id,
            Department = 'Sales',
            UserRoleId = salesRole.Id
        );


        User user2 = new User(
            FirstName = 'Test',
            LastName = 'User Two',
            Alias = 'tuser2',
            Email = 'user2' + uniqueKey + '@test.com',
            Username = 'user2' + uniqueKey + '@test.com',
            CommunityNickname = 'user2' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            ManagerId = managerUser.Id,
            Department = 'Engineering',
            UserRoleId = salesRole.Id
        );


        insert new List<User>{
            user1,
            user2
        };
    }


    /*
     * ============================================================
     * HELPERS
     * ============================================================
     */
    private static User getManager() {

        return [
            SELECT Id, Name
            FROM User
            WHERE LastName = 'Manager'
            AND FirstName = 'Test'
            LIMIT 1
        ];
    }


    private static User getUserOne() {

        return [
            SELECT Id, Name
            FROM User
            WHERE LastName = 'User One'
            AND FirstName = 'Test'
            LIMIT 1
        ];
    }


    private static User getUserTwo() {

        return [
            SELECT Id, Name
            FROM User
            WHERE LastName = 'User Two'
            AND FirstName = 'Test'
            LIMIT 1
        ];
    }


    /*
     * ============================================================
     * GET ACCESS - NO USER SETTING
     * ============================================================
     */
    @IsTest
    static void testGetAccessWithoutSetting() {

        User user1 = getUserOne();

        Test.startTest();

        Map<String, Boolean> result =
            UserButtonAccessController.getAccess(user1.Id);

        Test.stopTest();


        System.assertNotEquals(
            null,
            result
        );

        System.assertEquals(false, result.get('create'));
        System.assertEquals(false, result.get('edit'));
        System.assertEquals(false, result.get('delete'));
        System.assertEquals(false, result.get('exportCsv'));
        System.assertEquals(false, result.get('convertLead'));
    }


    /*
     * ============================================================
     * GET ACCESS - WITH HIERARCHY CUSTOM SETTING
     * ============================================================
     */
    @IsTest
    static void testGetAccessWithSetting() {

        User user1 = getUserOne();


        User_Button_Access__c setting =
            new User_Button_Access__c(
                SetupOwnerId = user1.Id,
                User_Id__c = user1.Id,
                Create_Access__c = true,
                Edit_Access__c = false,
                Delete_Access__c = true,
                Export_Access__c = true,
                Convert_Access__c = false
            );

        insert setting;


        Test.startTest();

        Map<String, Boolean> result =
            UserButtonAccessController.getAccess(user1.Id);

        Test.stopTest();


        System.assertEquals(
            true,
            result.get('create')
        );

        System.assertEquals(
            false,
            result.get('edit')
        );

        System.assertEquals(
            true,
            result.get('delete')
        );

        System.assertEquals(
            true,
            result.get('exportCsv')
        );

        System.assertEquals(
            false,
            result.get('convertLead')
        );
    }


    /*
     * ============================================================
     * UPDATE ACCESS - SINGLE USER
     * ============================================================
     */
    @IsTest
    static void testUpdateAccessSingleUser() {

        User user1 = getUserOne();


        Test.startTest();

        UserButtonAccessController.updateAccess(
            new List<Id>{ user1.Id },
            true,
            true,
            false,
            true,
            true
        );

        Test.stopTest();


        User_Button_Access__c result = [
            SELECT
                SetupOwnerId,
                User_Id__c,
                Create_Access__c,
                Edit_Access__c,
                Delete_Access__c,
                Export_Access__c,
                Convert_Access__c
            FROM User_Button_Access__c
            WHERE SetupOwnerId = :user1.Id
            LIMIT 1
        ];


        System.assertEquals(
            user1.Id,
            result.SetupOwnerId
        );

        System.assertEquals(
            user1.Id,
            result.User_Id__c
        );

        System.assertEquals(
            true,
            result.Create_Access__c
        );

        System.assertEquals(
            true,
            result.Edit_Access__c
        );

        System.assertEquals(
            false,
            result.Delete_Access__c
        );

        System.assertEquals(
            true,
            result.Export_Access__c
        );

        System.assertEquals(
            true,
            result.Convert_Access__c
        );
    }


    /*
     * ============================================================
     * UPDATE ACCESS - MULTIPLE USERS
     * ============================================================
     */
    @IsTest
    static void testUpdateAccessMultipleUsers() {

        User user1 = getUserOne();
        User user2 = getUserTwo();


        Test.startTest();

        UserButtonAccessController.updateAccess(
            new List<Id>{
                user1.Id,
                user2.Id
            },
            true,
            false,
            true,
            false,
            true
        );

        Test.stopTest();


        List<User_Button_Access__c> results = [
            SELECT
                SetupOwnerId,
                User_Id__c,
                Create_Access__c,
                Edit_Access__c,
                Delete_Access__c,
                Export_Access__c,
                Convert_Access__c
            FROM User_Button_Access__c
            WHERE SetupOwnerId IN :new Set<Id>{
                user1.Id,
                user2.Id
            }
        ];


        System.assertEquals(
            2,
            results.size(),
            'Two settings should be created'
        );


        for (User_Button_Access__c result : results) {

            System.assertEquals(
                true,
                result.Create_Access__c
            );

            System.assertEquals(
                false,
                result.Edit_Access__c
            );

            System.assertEquals(
                true,
                result.Delete_Access__c
            );

            System.assertEquals(
                false,
                result.Export_Access__c
            );

            System.assertEquals(
                true,
                result.Convert_Access__c
            );
        }
    }


    /*
     * ============================================================
     * UPDATE EXISTING SETTING
     * ============================================================
     */
    @IsTest
    static void testUpdateExistingSetting() {

        User user1 = getUserOne();


        User_Button_Access__c setting =
            new User_Button_Access__c(
                SetupOwnerId = user1.Id,
                User_Id__c = user1.Id,
                Create_Access__c = false,
                Edit_Access__c = false,
                Delete_Access__c = false,
                Export_Access__c = false,
                Convert_Access__c = false
            );

        insert setting;


        Test.startTest();

        UserButtonAccessController.updateAccess(
            new List<Id>{ user1.Id },
            true,
            true,
            true,
            true,
            true
        );

        Test.stopTest();


        User_Button_Access__c updatedSetting = [
            SELECT
                Id,
                Create_Access__c,
                Edit_Access__c,
                Delete_Access__c,
                Export_Access__c,
                Convert_Access__c
            FROM User_Button_Access__c
            WHERE SetupOwnerId = :user1.Id
            LIMIT 1
        ];


        System.assertEquals(
            setting.Id,
            updatedSetting.Id,
            'Existing custom setting should be updated'
        );

        System.assertEquals(true, updatedSetting.Create_Access__c);
        System.assertEquals(true, updatedSetting.Edit_Access__c);
        System.assertEquals(true, updatedSetting.Delete_Access__c);
        System.assertEquals(true, updatedSetting.Export_Access__c);
        System.assertEquals(true, updatedSetting.Convert_Access__c);
    }


    /*
     * ============================================================
     * UPDATE ACCESS - EMPTY LIST
     * ============================================================
     */
    @IsTest
    static void testUpdateAccessEmptyList() {

        Integer beforeCount = [
            SELECT COUNT()
            FROM User_Button_Access__c
        ];


        Test.startTest();

        UserButtonAccessController.updateAccess(
            new List<Id>(),
            true,
            true,
            true,
            true,
            true
        );

        Test.stopTest();


        Integer afterCount = [
            SELECT COUNT()
            FROM User_Button_Access__c
        ];


        System.assertEquals(
            beforeCount,
            afterCount,
            'No records should be created'
        );
    }


    /*
     * ============================================================
     * UPDATE ACCESS - NULL LIST
     * ============================================================
     */
    @IsTest
    static void testUpdateAccessNullList() {

        Test.startTest();

        UserButtonAccessController.updateAccess(
            null,
            true,
            true,
            true,
            true,
            true
        );

        Test.stopTest();


        System.assert(
            true,
            'Null user list should safely return'
        );
    }


    /*
     * ============================================================
     * GET TEAM MEMBERS WITH FILTERS
     * ============================================================
     */
    @IsTest
    static void testGetTeamMembersWithFilters() {

        User manager = getManager();


        System.runAs(manager) {

            Test.startTest();

            UserButtonAccessController.TeamMemberResponse response =
                UserButtonAccessController.getTeamMembersWithFilters();

            Test.stopTest();


            System.assertNotEquals(
                null,
                response
            );

            System.assertNotEquals(
                null,
                response.users
            );

            System.assertNotEquals(
                null,
                response.roles
            );

            System.assertNotEquals(
                null,
                response.departments
            );


            System.assertEquals(
                3,
                response.users.size(),
                'Manager should see themselves and their two direct reports'
            );


            Set<String> departments =
                new Set<String>(response.departments);


            System.assert(
                departments.contains('Sales'),
                'Sales department should be returned'
            );


            System.assert(
                departments.contains('Engineering'),
                'Engineering department should be returned'
            );


            System.assert(
                response.roles.size() > 0,
                'At least one role should be returned'
            );
        }
    }


    /*
     * ============================================================
     * VERIFY THE MANAGER AND THEIR DIRECT REPORTS ARE RETURNED
     * ============================================================
     */
    @IsTest
    static void testTeamMembersIncludeSelfAndDirectReports() {

        User manager = getManager();
        User user1 = getUserOne();
        User user2 = getUserTwo();


        System.runAs(manager) {

            Test.startTest();

            UserButtonAccessController.TeamMemberResponse response =
                UserButtonAccessController.getTeamMembersWithFilters();

            Test.stopTest();


            Set<Id> returnedUserIds = new Set<Id>();

            for (User u : response.users) {
                returnedUserIds.add(u.Id);
            }


            System.assertEquals(
                true,
                returnedUserIds.contains(user1.Id)
            );

            System.assertEquals(
                true,
                returnedUserIds.contains(user2.Id)
            );

            System.assertEquals(
                true,
                returnedUserIds.contains(manager.Id),
                'The signed-in user should appear in their own list'
            );
        }
    }


    /*
     * ============================================================
     * ROLE HIERARCHY: ROLES BELOW YOURS ARE INCLUDED, OTHERS ARE NOT
     * ============================================================
     */
    private static User newUser(String lastName, Id roleId, String key) {
        return new User(
            FirstName = 'Hierarchy',
            LastName = lastName,
            Alias = ('h' + lastName).left(8),
            Email = lastName.toLowerCase() + key + '@test.com',
            Username = lastName.toLowerCase() + key + '@test.com',
            CommunityNickname = lastName.toLowerCase() + key,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = UserInfo.getProfileId(),
            UserRoleId = roleId
        );
    }

    @IsTest
    static void testTeamMembersIncludeRoleHierarchy() {
        String key = String.valueOf(DateTime.now().getTime());
        User head;
        User subordinate;
        User grandSubordinate;
        User outsider;

        System.runAs(new User(Id = UserInfo.getUserId())) {
            UserRole headRole = new UserRole(Name = 'Head ' + key);
            UserRole otherRole = new UserRole(Name = 'Other ' + key);
            insert new List<UserRole>{ headRole, otherRole };

            UserRole childRole = new UserRole(Name = 'Child ' + key, ParentRoleId = headRole.Id);
            insert childRole;
            UserRole grandchildRole = new UserRole(Name = 'Grandchild ' + key, ParentRoleId = childRole.Id);
            insert grandchildRole;

            head = newUser('Head', headRole.Id, key);
            subordinate = newUser('Child', childRole.Id, key);
            grandSubordinate = newUser('Grandchild', grandchildRole.Id, key);
            outsider = newUser('Outsider', otherRole.Id, key);
            insert new List<User>{ head, subordinate, grandSubordinate, outsider };
        }

        System.runAs(head) {
            Test.startTest();
            UserButtonAccessController.TeamMemberResponse response =
                UserButtonAccessController.getTeamMembersWithFilters();
            Test.stopTest();

            Set<Id> returnedUserIds = new Set<Id>();
            for (User u : response.users) {
                returnedUserIds.add(u.Id);
            }

            System.assert(returnedUserIds.contains(head.Id), 'The signed-in user should be listed');
            System.assert(returnedUserIds.contains(subordinate.Id), 'Users in a child role should be listed');
            System.assert(returnedUserIds.contains(grandSubordinate.Id), 'Users in a grandchild role should be listed');
            System.assert(!returnedUserIds.contains(outsider.Id), 'Users outside the hierarchy should not be listed');
        }
    }

    @IsTest
    static void testSubordinateRoleIdsWithoutRole() {
        System.assertEquals(
            0,
            UserButtonAccessController.getSubordinateRoleIds(null).size(),
            'A user without a role has no subordinate roles'
        );
    }
}