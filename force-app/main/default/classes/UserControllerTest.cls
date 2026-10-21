/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : UserControllerTest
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
private class UserControllerTest {

    @IsTest
    static void testGetLoggedInUser() {

        User currentUser = [
            SELECT Id, Name, Email, Profile.Name
            FROM User
            WHERE Id = :UserInfo.getUserId()
            LIMIT 1
        ];

        Test.startTest();

        User result = UserController.getLoggedInUser();

        Test.stopTest();

        System.assertNotEquals(
            null,
            result,
            'Logged-in user should not be null'
        );

        System.assertEquals(
            currentUser.Id,
            result.Id,
            'Returned user should be the current logged-in user'
        );

        System.assertEquals(
            currentUser.Name,
            result.Name,
            'User name should match'
        );

        System.assertEquals(
            currentUser.Email,
            result.Email,
            'User email should match'
        );

        System.assertEquals(
            currentUser.Profile.Name,
            result.Profile.Name,
            'Profile name should match'
        );
    }
}