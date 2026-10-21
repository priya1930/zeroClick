/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : buttonAccessController
 * Author          : Hardik Sharma
 * Created Date    : Feb 4, 2026
 * Last Modified By: Hardik Sharma
 * Last Modified On: Feb 4, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Feb 4, 2026  │ Hardik Sharma   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */

public with sharing class ButtonAccessController {

    @AuraEnabled(cacheable=true)
    public static UserButtonAccessDTO getButtonAccess() {

        Id currentUserId = UserInfo.getUserId();

        // -----------------------------
        // 1️⃣ Manager check
        // -----------------------------
        Boolean isManager = [
            SELECT COUNT()
            FROM User
            WHERE IsActive = true
            AND ManagerId = :currentUserId
        ] > 0;

        if (isManager) {
            return new UserButtonAccessDTO(true, true, true);
        }

        // -----------------------------
        // 2️⃣ Custom Setting (SAFE WAY)
        // -----------------------------
        User_Button_Access__c settingRec =
            User_Button_Access__c.getInstance(currentUserId);

        // No setting → no access
        if (settingRec == null) {
            return new UserButtonAccessDTO(false, false, false);
        }

        return new UserButtonAccessDTO(
            settingRec.Create_Access__c,
            settingRec.Edit_Access__c,
            settingRec.Delete_Access__c
        );
    }

    public class UserButtonAccessDTO {
        @AuraEnabled public Boolean canCreate;
        @AuraEnabled public Boolean canEdit;
        @AuraEnabled public Boolean canDelete;

        public UserButtonAccessDTO(
            Boolean c,
            Boolean e,
            Boolean d
        ) {
            canCreate = c;
            canEdit   = e;
            canDelete = d;
        }
    }
}