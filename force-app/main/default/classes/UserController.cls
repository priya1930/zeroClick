/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : UserController
 * Author          : Hardik Sharma
 * Created Date    : Feb 20, 2026
 * Last Modified By: Hardik Sharma
 * Last Modified On: Feb 20, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Feb 20, 2026  │ Hardik Sharma   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */
public with sharing class UserController {
    
    @AuraEnabled(cacheable=true)
    public static User getLoggedInUser() {
        return [
            SELECT Id, Name, Email, Profile.Name
            FROM User
            WHERE Id = :UserInfo.getUserId()
        ];
    }
}