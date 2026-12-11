/**
 * Tests for ChangePasswordController, the controller of the standard Salesforce site page
 * ChangePassword.page.
 *
 * Site.changePassword only changes a password when it runs on a Salesforce site. In a test it
 * returns null, so these tests check that the page's fields reach the controller and that the
 * call completes without an error.
 */
@IsTest
private class ChangePasswordControllerTest {

    @IsTest
    static void changePasswordOutsideASiteReturnsNull() {
        ChangePasswordController controller = new ChangePasswordController();
        controller.oldPassword = 'OldPassword1!';
        controller.newPassword = 'NewPassword1!';
        controller.verifyNewPassword = 'NewPassword1!';

        Test.startTest();
        PageReference result = controller.changePassword();
        Test.stopTest();

        Assert.isNull(result, 'Outside a site, Site.changePassword returns null');
        Assert.areEqual('OldPassword1!', controller.oldPassword);
        Assert.areEqual('NewPassword1!', controller.newPassword);
        Assert.areEqual('NewPassword1!', controller.verifyNewPassword);
    }

    @IsTest
    static void mismatchedPasswordsDoNotThrow() {
        ChangePasswordController controller = new ChangePasswordController();
        controller.oldPassword = 'OldPassword1!';
        controller.newPassword = 'NewPassword1!';
        controller.verifyNewPassword = 'Different1!';

        Test.startTest();
        PageReference result = controller.changePassword();
        Test.stopTest();

        Assert.isNull(result, 'Mismatched passwords should not navigate anywhere');
    }
}
