/**
* @File Name : LeadKanbanController.cls
* @Description :
* @Author :
* @Last Modified By :
* @Last Modified On : October 6, 2025
* @Modification Log :
*==============================================================================
* Ver | Date | Author | Modification
*==============================================================================
* 1.0 | October 6, 2025 |   | Initial Version
**/

// public with sharing class LeadKanbanController {

//     @AuraEnabled(cacheable=true)
//     public static Map<String, List<Lead>> getLeadsByStatus(
//         String searchKey,
//         String dateFilter,
//         Date fromDate,
//         Date toDate
//     ) {
//         try {

//             String baseQuery = 
//                 'SELECT Id, Name, Company, Status, Email, Phone, LeadScore__c, CreatedDate ' +
//                 'FROM Lead WHERE Id != null ';

//             /* 🔍 SEARCH FILTER */
//             if (String.isNotBlank(searchKey)) {
//                 baseQuery += 
//                     'AND (Name LIKE \'%' + String.escapeSingleQuotes(searchKey) + '%\' ' +
//                     'OR Company LIKE \'%' + String.escapeSingleQuotes(searchKey) + '%\') ';
//             }

//             /* 📅 DATE FILTER */
//             if (String.isNotBlank(dateFilter)) {

//                 if (dateFilter == 'THIS_WEEK') {
//                     baseQuery += 'AND CreatedDate = THIS_WEEK ';
//                 }
//                 else if (dateFilter == 'THIS_MONTH') {
//                     baseQuery += 'AND CreatedDate = THIS_MONTH ';
//                 }
//                 else if (dateFilter == 'THIS_YEAR') {
//                     baseQuery += 'AND CreatedDate = THIS_YEAR ';
//                 }
//                 else if (dateFilter == 'LAST_WEEK') {
//                     baseQuery += 'AND CreatedDate = LAST_WEEK ';
//                 }
//                 else if (dateFilter == 'LAST_MONTH') {
//                     baseQuery += 'AND CreatedDate = LAST_MONTH ';
//                 }
//                 else if (dateFilter == 'LAST_YEAR') {
//                     baseQuery += 'AND CreatedDate = LAST_YEAR ';
//                 }
//                 else if (dateFilter == 'CUSTOM' && fromDate != null && toDate != null) {
//                     baseQuery += 
//                         'AND CreatedDate >= :fromDate ' +
//                         'AND CreatedDate <= :toDate ';
//                 }
//             }

//             baseQuery += 'ORDER BY CreatedDate DESC';
            
//             List<Lead> leads = Database.query(baseQuery);

//             Map<String, List<Lead>> result = new Map<String, List<Lead>>();

//             for (Lead l : leads) {
//                 if (!result.containsKey(l.Status)) {
//                     result.put(l.Status, new List<Lead>());
//                 }
//                 result.get(l.Status).add(l);
//             }
            
//             return result;

//         } catch (Exception e) {
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameLeadKanbanController,
//                 GlobalConstants.MethodNameGetLeadsByStatus,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 null
//             );
//             return new Map<String, List<Lead>>();
//         }
//     }

//     @AuraEnabled
//     public static void updateLeadStatus(Id leadId, String newStatus) {
//         try {
//             Lead l = [SELECT Id, Status FROM Lead WHERE Id = :leadId LIMIT 1];
//             l.Status = newStatus;
//             update l;
//         } catch(Exception e) {
//             GenericErrorLog.logException(
//                 GlobalConstants.ClassNameLeadKanbanController,
//                 GlobalConstants.MethodNameUpdateLeadStatus,
//                 GlobalConstants.ErrorHigh,
//                 e,
//                 null
//             );
//         }
//     }
// }
public with sharing class LeadKanbanController {

    @AuraEnabled(cacheable=true)
    public static Map<String, List<Lead>> getLeadsByStatus(String searchKey, String dateFilter, Date fromDate, Date toDate ){
        try {
            System.debug('===== START: getLeadsByStatus =====');
            System.debug('SearchKey: ' + searchKey);
            System.debug('DateFilter: ' + dateFilter);
            System.debug('FromDate: ' + fromDate);
            System.debug('ToDate: ' + toDate);

            String baseQuery = 'SELECT Id, Name, Company, Status, Email, Phone, LeadScore__c, CreatedDate ' + 'FROM Lead WHERE Id != null ';

            /* 🔍 SEARCH FILTER */
            if (String.isNotBlank(searchKey)) {
                baseQuery += 'AND (Name LIKE \'%' + String.escapeSingleQuotes(searchKey) + '%\' ' +
                    'OR Company LIKE \'%' + String.escapeSingleQuotes(searchKey) + '%\') ';
                System.debug('Search filter applied');
            }

            /* 📅 DATE FILTER */
            if (String.isNotBlank(dateFilter)) {

                System.debug('Applying Date Filter: ' + dateFilter);

                if (dateFilter == 'THIS_WEEK') {
                    baseQuery += 'AND CreatedDate = THIS_WEEK ';
                }
                else if (dateFilter == 'THIS_MONTH') {
                    baseQuery += 'AND CreatedDate = THIS_MONTH ';
                }
                else if (dateFilter == 'THIS_YEAR') {
                    baseQuery += 'AND CreatedDate = THIS_YEAR ';
                }
                else if (dateFilter == 'LAST_WEEK') {
                    baseQuery += 'AND CreatedDate = LAST_WEEK ';
                }
                else if (dateFilter == 'LAST_MONTH') {
                    baseQuery += 'AND CreatedDate = LAST_MONTH ';
                }
                else if (dateFilter == 'LAST_YEAR') {
                    baseQuery += 'AND CreatedDate = LAST_YEAR ';
                }
                else if (dateFilter == 'CUSTOM' && fromDate != null && toDate != null) {

                    // 🔥 FIX FOR DATETIME ISSUE
                    DateTime startDateTime = DateTime.newInstance(fromDate, Time.newInstance(0, 0, 0, 0));

                    DateTime endDateTime = DateTime.newInstance( toDate, Time.newInstance(23, 59, 59, 999));

                    System.debug('Custom StartDateTime: ' + startDateTime);
                    System.debug('Custom EndDateTime: ' + endDateTime);

                    baseQuery += 'AND CreatedDate >= :startDateTime ' + 'AND CreatedDate <= :endDateTime ';
                }
            }

            baseQuery += 'ORDER BY CreatedDate DESC LIMIT 50000';

            System.debug('Final Query: ' + baseQuery);

            List<Lead> leads = Database.query(baseQuery);

            System.debug('Total Leads Returned: ' + leads.size());

            Map<String, List<Lead>> result = new Map<String, List<Lead>>();

            for (Lead l : leads) {
                if (!result.containsKey(l.Status)) {
                    result.put(l.Status, new List<Lead>());
                }
                result.get(l.Status).add(l);
            }

            System.debug('Total Status Buckets: ' + result.size());
            System.debug('===== END SUCCESS =====');

            return result;

        } catch (Exception e) {

            System.debug('ERROR: ' + e.getMessage());
            System.debug('STACK: ' + e.getStackTraceString());
            GenericErrorLog.logException(GlobalConstants.ClassNameLeadKanbanController, GlobalConstants.MethodNameGetLeadsByStatus, GlobalConstants.ErrorHigh, e,null );

            return new Map<String, List<Lead>>();
        }
    }

    @AuraEnabled
    public static void updateLeadStatus(Id leadId, String newStatus) {
        try {

            System.debug('===== START: updateLeadStatus =====');
            System.debug('LeadId: ' + leadId);
            System.debug('NewStatus: ' + newStatus);

            Lead l = [ SELECT Id, Status FROM Lead WHERE Id = :leadId LIMIT 1];

            System.debug('Old Status: ' + l.Status);

            l.Status = newStatus;
            update l;

            System.debug('debug line ::212::' + l.status);
            System.debug('Lead updated successfully');
            System.debug('===== END SUCCESS =====');

        } catch (Exception e) {

            System.debug('ERROR in updateLeadStatus: ' + e.getMessage());
            GenericErrorLog.logException( GlobalConstants.ClassNameLeadKanbanController, GlobalConstants.MethodNameUpdateLeadStatus, GlobalConstants.ErrorHigh, e, null);
        }
    }
}