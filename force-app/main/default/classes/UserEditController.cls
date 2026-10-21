/* public with sharing class UserEditController {

    @AuraEnabled
    public Id recordId { get; set; }

    public User userRecord { get; set; }

    // VF uses this wrapper for Name split / concat
    public String firstName { get; set; }
    public String lastName { get; set; }

    public UserEditController() {
        recordId = ApexPages.currentPage().getParameters().get('id');
        if (recordId != null) {
            userRecord = [SELECT Id, FirstName, LastName, ManagerId, 
                                 CompanyName, Phone, MobilePhone, 
                                 Email, Name
                          FROM User
                          WHERE Id = :recordId];

            // Split name into Fname + Lname
            firstName = userRecord.FirstName;
            lastName  = userRecord.LastName;
        }
    }

    
    public PageReference saveUser() {

        userRecord.FirstName = firstName;
        userRecord.LastName  = lastName;

        update userRecord;

        return new PageReference('/' + userRecord.Id);
    }
} */
public with sharing class UserEditController {

    public User userRecord { get; set; }
    public String firstName { get; set; }
    public String lastName  { get; set; }

    // REQUIRED constructor for Lightning Quick Actions
    public UserEditController(ApexPages.StandardController std) {

        User u = (User) std.getRecord();

        userRecord = [
            SELECT Id,
                   FirstName,
                   LastName,
                   ManagerId,
                   CompanyName,
                   Phone,
                   MobilePhone,
                   Email
            FROM User
            WHERE Id = :u.Id
        ];

        firstName = userRecord.FirstName;
        lastName  = userRecord.LastName;
    }

    // SAVE
    public PageReference saveUser() {

        userRecord.FirstName = firstName;
        userRecord.LastName  = lastName;

        update userRecord;

        // MUST return null for Quick Action
        return null;
    }
}