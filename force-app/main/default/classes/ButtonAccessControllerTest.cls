/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : ButtonAccessControllerTest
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

@IsTest
private class ButtonAccessControllerTest {

    /*
     * Helper method to create a test user
     */
    private static User createUser(String uniqueKey, Id managerId) {

        Profile p = [
            SELECT Id
            FROM Profile
            WHERE Id = :UserInfo.getProfileId()
            LIMIT 1
        ];

        User u = new User(
            FirstName = 'Test',
            LastName = 'User ' + uniqueKey,
            Alias = ('u' + uniqueKey).left(8),
            Email = 'testuser' + uniqueKey + '@test.com',
            Username = 'testuser' + uniqueKey + System.currentTimeMillis() + '@test.com',
            CommunityNickname = 'test' + uniqueKey + System.currentTimeMillis(),
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            ManagerId = managerId
        );

        insert u;
        return u;
    }


    /*
     * TEST 1
     * User is a Manager
     *
     * Expected:
     * Create = true
     * Edit   = true
     * Delete = true
     */
    @IsTest
    static void testManagerGetsFullAccess() {

        User managerUser = createUser('Manager', null);

        // Create another user reporting to managerUser
        User subordinateUser = createUser(
            'Subordinate',
            managerUser.Id
        );

        System.runAs(managerUser) {

            Test.startTest();

            ButtonAccessController.UserButtonAccessDTO result =
                ButtonAccessController.getButtonAccess();

            Test.stopTest();

            System.assertNotEquals(
                null,
                result,
                'DTO should not be null'
            );

            System.assertEquals(
                true,
                result.canCreate,
                'Manager should have Create access'
            );

            System.assertEquals(
                true,
                result.canEdit,
                'Manager should have Edit access'
            );

            System.assertEquals(
                true,
                result.canDelete,
                'Manager should have Delete access'
            );
        }
    }


    /*
     * TEST 2
     * User is NOT a manager but has Custom Setting
     *
     * Expected permissions should come from
     * User_Button_Access__c.
     */
    @IsTest
    static void testCustomSettingAccess() {

        User normalUser = createUser('CustomSetting', null);

        /*
         * Hierarchy Custom Setting record
         * SetupOwnerId = User Id
         */
        User_Button_Access__c accessSetting =
            new User_Button_Access__c(
                SetupOwnerId = normalUser.Id,
                Create_Access__c = true,
                Edit_Access__c = false,
                Delete_Access__c = true
            );

        insert accessSetting;

        System.runAs(normalUser) {

            Test.startTest();

            ButtonAccessController.UserButtonAccessDTO result =
                ButtonAccessController.getButtonAccess();

            Test.stopTest();

            System.assertNotEquals(
                null,
                result,
                'DTO should not be null'
            );

            System.assertEquals(
                true,
                result.canCreate,
                'Create permission should come from Custom Setting'
            );

            System.assertEquals(
                false,
                result.canEdit,
                'Edit permission should come from Custom Setting'
            );

            System.assertEquals(
                true,
                result.canDelete,
                'Delete permission should come from Custom Setting'
            );
        }
    }


    /*
     * TEST 3
     * User is NOT a manager and has NO Custom Setting
     *
     * Expected:
     * Create = false
     * Edit   = false
     * Delete = false
     */
    @IsTest
    static void testNoSettingReturnsNoAccess() {

        User normalUser = createUser('NoSetting', null);

        System.runAs(normalUser) {

            Test.startTest();

            ButtonAccessController.UserButtonAccessDTO result =
                ButtonAccessController.getButtonAccess();

            Test.stopTest();

            System.assertNotEquals(
                null,
                result,
                'DTO should not be null'
            );

            System.assertEquals(
                false,
                result.canCreate,
                'User without setting should not have Create access'
            );

            System.assertEquals(
                false,
                result.canEdit,
                'User without setting should not have Edit access'
            );

            System.assertEquals(
                false,
                result.canDelete,
                'User without setting should not have Delete access'
            );
        }
    }
}