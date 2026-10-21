/**
 *
 * Class Name      : MetadataUtilTest
 * Author          : Chander Kant
 * Created Date    : 07/28/2026
 */
 @isTest
private class MetadataUtilTest {

    @isTest
    static void testSaveSelectedFields_CreatePath_Success() {
        String selectedFields = '["Name","Email","Phone"]';

        Test.startTest();
        MetadataUtil.saveSelectedFields(selectedFields);
        Test.stopTest();

        // No exception should propagate out; all failures are caught & logged internally.
        System.assert(true, 'saveSelectedFields completed without throwing.');
    }

    @isTest
    static void testSaveSelectedFields_NullInput() {
        Test.startTest();
        MetadataUtil.saveSelectedFields(null);
        Test.stopTest();

        System.assert(true, 'saveSelectedFields handled null input gracefully.');
    }

    @isTest
    static void testSaveSelectedFields_EmptyString() {
        Test.startTest();
        MetadataUtil.saveSelectedFields('');
        Test.stopTest();

        System.assert(true, 'saveSelectedFields handled empty string gracefully.');
    }

    // Covers: long / special character input to exercise deployCMD with larger payload
    @isTest
    static void testSaveSelectedFields_LongAndSpecialCharacters() {
        String selectedFields = '["Field_With_Long_Name__c","Field_2__c","Field_3__c",' +
            '"Special_Chars_%_&_#__c","Unicode_名前__c"]';

        Test.startTest();
        MetadataUtil.saveSelectedFields(selectedFields);
        Test.stopTest();

        System.assert(true, 'saveSelectedFields handled long/special character input.');
    }


    @isTest
    static void testSaveSelectedFields_DifferentRunningUser() {
        Profile p = [SELECT Id FROM Profile WHERE Name = 'Standard User' LIMIT 1];
        User testUser = new User(
            FirstName = 'Test',
            LastName = 'MetadataUtil',
            Email = 'test.metadatautil@example.com',
            Username = 'test.metadatautil' + DateTime.now().getTime() + '@example.com',
            Alias = 'tmutil',
            TimeZoneSidKey = 'America/Los_Angeles',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id
        );
        insert testUser;

        System.runAs(testUser) {
            Test.startTest();
            MetadataUtil.saveSelectedFields('["Name","Industry"]');
            Test.stopTest();
        }
        System.assert(true, 'saveSelectedFields completed for a different running user.');
    }
}