@IsTest
private class UserEditControllerTest {

    /*
     * ============================================================
     * CREATE TEST USER
     * ============================================================
     */
    private static User createTestUser() {

        Profile p = [
            SELECT Id
            FROM Profile
            WHERE Id = :UserInfo.getProfileId()
            LIMIT 1
        ];

        String uniqueKey = String.valueOf(DateTime.now().getTime());

        User u = new User(
            FirstName = 'Old',
            LastName = 'Name',
            Alias = 'tuser',
            Email = 'user' + uniqueKey + '@test.com',
            Username = 'user' + uniqueKey + '@test.com',
            CommunityNickname = 'user' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            CompanyName = 'Test Company',
            Phone = '9999999999',
            MobilePhone = '8888888888'
        );

        insert u;

        return u;
    }


    /*
     * ============================================================
     * TEST CONSTRUCTOR
     * ============================================================
     */
    @IsTest
    static void testConstructor() {

        User testUser = createTestUser();

        ApexPages.StandardController stdController =
            new ApexPages.StandardController(testUser);

        Test.startTest();

        UserEditController controller =
            new UserEditController(stdController);

        Test.stopTest();


        System.assertNotEquals(
            null,
            controller,
            'Controller should be created'
        );


        System.assertNotEquals(
            null,
            controller.userRecord,
            'User record should be loaded'
        );


        System.assertEquals(
            testUser.Id,
            controller.userRecord.Id
        );


        System.assertEquals(
            'Old',
            controller.firstName,
            'First Name should be populated from User record'
        );


        System.assertEquals(
            'Name',
            controller.lastName,
            'Last Name should be populated from User record'
        );


        System.assertEquals(
            'Test Company',
            controller.userRecord.CompanyName
        );


        System.assertEquals(
            '9999999999',
            controller.userRecord.Phone
        );


        System.assertEquals(
            '8888888888',
            controller.userRecord.MobilePhone
        );
    }


    /*
     * ============================================================
     * TEST SAVE USER
     * ============================================================
     */
    @IsTest
    static void testSaveUser() {

        User testUser = createTestUser();

        ApexPages.StandardController stdController =
            new ApexPages.StandardController(testUser);

        UserEditController controller =
            new UserEditController(stdController);


        controller.firstName = 'Updated';
        controller.lastName = 'User';


        Test.startTest();

        PageReference result =
            controller.saveUser();

        Test.stopTest();


        /*
         * Quick Action should return null
         */
        System.assertEquals(
            null,
            result,
            'saveUser should return null'
        );


        User updatedUser = [
            SELECT
                Id,
                FirstName,
                LastName
            FROM User
            WHERE Id = :testUser.Id
        ];


        System.assertEquals(
            'Updated',
            updatedUser.FirstName,
            'First Name should be updated'
        );


        System.assertEquals(
            'User',
            updatedUser.LastName,
            'Last Name should be updated'
        );
    }


    /*
     * ============================================================
     * VERIFY OTHER USER FIELDS ARE NOT LOST
     * ============================================================
     */
    @IsTest
    static void testSavePreservesOtherFields() {

        User testUser = createTestUser();

        ApexPages.StandardController stdController =
            new ApexPages.StandardController(testUser);

        UserEditController controller =
            new UserEditController(stdController);


        controller.firstName = 'Hardik';
        controller.lastName = 'Sharma';


        Test.startTest();

        controller.saveUser();

        Test.stopTest();


        User updatedUser = [
            SELECT
                FirstName,
                LastName,
                CompanyName,
                Phone,
                MobilePhone,
                Email
            FROM User
            WHERE Id = :testUser.Id
        ];


        System.assertEquals(
            'Hardik',
            updatedUser.FirstName
        );


        System.assertEquals(
            'Sharma',
            updatedUser.LastName
        );


        System.assertEquals(
            'Test Company',
            updatedUser.CompanyName,
            'Company should remain unchanged'
        );


        System.assertEquals(
            '9999999999',
            updatedUser.Phone,
            'Phone should remain unchanged'
        );


        System.assertEquals(
            '8888888888',
            updatedUser.MobilePhone,
            'Mobile should remain unchanged'
        );
    }
}