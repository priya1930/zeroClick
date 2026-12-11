public with sharing class LeadConversionController {

@AuraEnabled(cacheable=true)
public static String getOrgCurrency() {
    return UserInfo.getDefaultCurrency();
}
    @AuraEnabled(cacheable=true)
    public static Lead getLeadSummary(Id leadId) {
        return [
            SELECT
            Id,
            Name,
            Email,
            Phone,
            LeadSource,
            Status,
            Rating,
            Company,
            Owner.Name,
            Conversion_Reason__c,
            ProductInterest__c,
            Technology__c,
            AnnualRevenue
        FROM Lead
        WHERE Id = :leadId
        LIMIT 1
        ];
    }

 @AuraEnabled
public static Id convertLead(
    Id leadId,
    String accountOption,      // 'new' | 'existing'
    String contactOption,      // 'new' | 'existing'
    Id existingAccountId,
    Id existingContactId,
    Boolean createOpportunity,
    String opportunityName
) {
    Database.LeadConvert lc = new Database.LeadConvert();
    system.debug('leadId ::convert lead :::'+leadId);
    lc.setLeadId(leadId);
    lc.setConvertedStatus('Qualified');

    /* ================= ACCOUNT HANDLING ================= */
    if (accountOption == 'existing' && existingAccountId != null) {
        lc.setAccountId(existingAccountId);
    }
    // else: Salesforce creates a NEW Account automatically

    /* ================= CONTACT HANDLING ================= */
    if (contactOption == 'existing' && existingContactId != null) {
        lc.setContactId(existingContactId);
    }
    // else: Salesforce creates a NEW Contact automatically

    /* ================= OPPORTUNITY HANDLING ================= */
    if (createOpportunity == true) {
        lc.setDoNotCreateOpportunity(false);

        if (String.isNotBlank(opportunityName)) {
            lc.setOpportunityName(opportunityName);
        }
    } else {
        lc.setDoNotCreateOpportunity(true);
    }

    /* ================= CONVERT ================= */
    // allOrNone = false: a failed conversion comes back in the result instead of throwing a
    // DmlException, so the user gets Salesforce's plain error message.
    Database.LeadConvertResult result = Database.convertLead(lc, false);

    if (!result.isSuccess()) {
        String message = result.getErrors()[0].getMessage();
        AuraHandledException error = new AuraHandledException(message);
        // Without setMessage, getMessage() returns "Script-thrown exception" outside Lightning
        // (for example in LeadActionRestController, which serves the React app).
        error.setMessage(message);
        throw error;
    }
     return result.getAccountId();
}


     @AuraEnabled(cacheable=true)
    public static List<Contact> getContactsByAccount(Id accountId) {
        if (accountId == null) return new List<Contact>();
        return [SELECT Id, Name, Email FROM Contact WHERE AccountId = :accountId ORDER BY Name LIMIT 100];
    }
}






























// public with sharing class LeadConversionController {

//     @AuraEnabled(cacheable=true)
//     public static Lead getLeadDetails(Id leadId) {
//         return [SELECT Id, FirstName, LastName, Company, Email, Phone, Status FROM Lead WHERE Id = :leadId LIMIT 1];
//     }

//     @AuraEnabled(cacheable=true)
//     public static List<Account> searchAccounts(String searchKey) {
//         return [SELECT Id, Name FROM Account WHERE Name LIKE :('%' + searchKey + '%') LIMIT 10];
//     }

//     @AuraEnabled
//     public static String convertLeadWithAccount(Id leadId, Boolean createOpportunity, String opportunityName, Date closeDate, String stageName, Id accountId, String newAccountName) {
//         Database.LeadConvert lc = new Database.LeadConvert();
//         lc.setLeadId(leadId);

//         if (accountId != null) {
//             lc.setAccountId(accountId);
//         } else if (newAccountName != null && newAccountName != '') {
//             Account acc = new Account(Name = newAccountName);
//             insert acc;
//             lc.setAccountId(acc.Id);
//         }

//         lc.setDoNotCreateOpportunity(!createOpportunity);
//         if (createOpportunity && opportunityName != null) {
//             lc.setOpportunityName(opportunityName);
//         }
 
//         Database.LeadConvertResult result = Database.convertLead(lc);
//         return result.getAccountId();
//     }
// }