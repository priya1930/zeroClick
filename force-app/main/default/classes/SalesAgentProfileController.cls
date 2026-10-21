/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : SalesAgentProfileController
 * Author          : Hardik Sharma
 * Created Date    : Jan 28, 2026
 * Last Modified By: <YourName>
 * Last Modified On: Jan 28, 2026
 * Description     : This class implements for fetching the sales agent profile and related information *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Jan 28, 2026  │ Hardik Sharma   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */


public with sharing class SalesAgentProfileController {

    /**
     * Kept for backward compatibility only (UI should use LDS for User/Manager).
     * Returns empty DTO to avoid breaking existing references.
     */
    @AuraEnabled(cacheable=true)
    public static AgentProfileDTO getAgentProfile(Id userId) {
        AgentProfileDTO dto = new AgentProfileDTO();
        dto.agent = null;
        dto.contactInfo = null;
        dto.manager = null;
        dto.teamMembers = new List<TeamMemberDTO>();
        return dto;
    }

    /**
     * Fetch team members reporting to the given manager.
     * Security: WITH SECURITY_ENFORCED ensures FLS/sharing.
     */
    @AuraEnabled(cacheable=true)
    public static List<TeamMemberDTO> getTeamMembers(Id managerId) {
        List<TeamMemberDTO> result = new List<TeamMemberDTO>();
        if (managerId == null) {
            return result;
        }
        for (User u : [
            SELECT Id, Name, Title
            FROM User
            WHERE ManagerId = :managerId
            WITH SECURITY_ENFORCED
            LIMIT 50
        ]) {
            result.add(new TeamMemberDTO(u.Id, u.Name, u.Title));
        }
        return result;
    }

    @AuraEnabled(cacheable=true)
    public static AgentStatsDTO getLoggedInAgentStats() {

        Id userId = UserInfo.getUserId();
        AgentStatsDTO stats = new AgentStatsDTO();

        User u = [
            SELECT Name, Title, City, Country,
                   Department,
                   LinkedIn__c,
                   Designation__c,
                   UserId__c,
                   Startworkinghours__c,
                   Endingworkinghours__c
            FROM User
            WHERE Id = :userId
            LIMIT 1
        ];

        stats.name        = u.Name;
        stats.role        = u.Title;
        stats.location    = String.join(
            new List<String>{ u.City, u.Country },
            ', '
        );
        stats.department         = u.Department;
        stats.linkedIn           = u.LinkedIn__c;
        stats.designation        = u.Designation__c;
        stats.userId             = u.UserId__c;
        stats.startWorkingHours  = u.Startworkinghours__c;
        stats.endingWorkingHours = u.Endingworkinghours__c;

        // Format work hours display string e.g. "8:00 AM - 5:00 PM"
        // if (u.Startworkinghours__c != null && u.Endingworkinghours__c != null) {
        //     stats.workHoursDisplay =
        //         formatTime(u.Startworkinghours__c) + ' - ' +
        //         formatTime(u.Endingworkinghours__c);
        // } else {
        //     stats.workHoursDisplay = '';
        // }

        // 1️⃣ Leads
        stats.leads = [
            SELECT COUNT()
            FROM Lead
            WHERE OwnerId = :userId
        ];

        // 2️⃣ Deals + Revenue
        AggregateResult oppAgg = [
            SELECT
                COUNT(Id) totalDeals,
                SUM(Amount) totalRevenue
            FROM Opportunity
            WHERE OwnerId = :userId
            AND IsWon = true
        ];

        stats.deals   = (Integer) oppAgg.get('totalDeals');
        stats.revenue = (Decimal) oppAgg.get('totalRevenue');

        if (stats.revenue == null) {
            stats.revenue = 0;
        }

        return stats;
    }

    /**
     * Format a Time value to "H:MM AM/PM" string.
     */
    // private static String formatTime(Time t) {
    //     Integer hr  = t.hour();
    //     Integer min = t.minute();
    //     String  ampm = hr >= 12 ? 'PM' : 'AM';
    //     Integer hr12 = Math.mod(hr, 12);
    //     if (hr12 == 0) hr12 = 12;
    //     return hr12 + ':' + min.format().leftPad(2).replace(' ', '0') + ' ' + ampm;
    // }


    // ================= DTO CLASSES =================

    public class AgentProfileDTO {
        @AuraEnabled public AgentDTO         agent;
        @AuraEnabled public ContactInfoDTO   contactInfo;
        @AuraEnabled public TeamMemberDTO    manager;
        @AuraEnabled public List<TeamMemberDTO> teamMembers;
    }

    //================== DTO FOR SALES AGENT HEADER =====
    public class AgentStatsDTO {
        @AuraEnabled public Integer  leads;
        @AuraEnabled public Integer  deals;
        @AuraEnabled public Decimal  revenue;
        @AuraEnabled public String   name;
        @AuraEnabled public String   role;
        @AuraEnabled public String   location;

        // New fields
        @AuraEnabled public String   department;
        @AuraEnabled public String   linkedIn;
        @AuraEnabled public String   designation;
        @AuraEnabled public String   userId;
        @AuraEnabled public DateTime startWorkingHours;
        @AuraEnabled public Time     endingWorkingHours;
        @AuraEnabled public String   workHoursDisplay;   // e.g. "8:00 AM - 5:00 PM"
    }

    public class AgentDTO {
        @AuraEnabled public Id     id;
        @AuraEnabled public String name;
        @AuraEnabled public String role;
        @AuraEnabled public String department;
        @AuraEnabled public String email;

        public AgentDTO(Id id, String name, String role, String dept, String email) {
            this.id         = id;
            this.name       = name;
            this.role       = role;
            this.department = dept;
            this.email      = email;
        }
    }

    //============ DTO FOR SALES AGENT CONTACT ==========
    public class ContactInfoDTO {
        @AuraEnabled public String email;
        @AuraEnabled public String chat;
        @AuraEnabled public String workLocation;
        @AuraEnabled public String jobTitle;
        @AuraEnabled public String department;
        @AuraEnabled public String businessAddress;

        // New fields
        @AuraEnabled public String linkedIn;
        @AuraEnabled public String designation;
        @AuraEnabled public String employeeId;      // mapped from UserId__c
        @AuraEnabled public String workHoursDisplay;

        public ContactInfoDTO(
            String email,
            String chat,
            String location,
            String job,
            String dept,
            String address
        ) {
            this.email           = email;
            this.chat            = chat;
            this.workLocation    = location;
            this.jobTitle        = job;
            this.department      = dept;
            this.businessAddress = address;
        }
    }

    //====== DTO FOR SALES AGENT TEAM MEMBER =======
    public class TeamMemberDTO {
        @AuraEnabled public Id     id;
        @AuraEnabled public String name;
        @AuraEnabled public String role;

        public TeamMemberDTO(Id id, String name, String role) {
            this.id   = id;
            this.name = name;
            this.role = role;
        }
    }
}


// public with sharing class SalesAgentProfileController {

//     /**
//      * Kept for backward compatibility only (UI should use LDS for User/Manager).
//      * Returns empty DTO to avoid breaking existing references.
//      */
//     @AuraEnabled(cacheable=true)
//     public static AgentProfileDTO getAgentProfile(Id userId) {
//         AgentProfileDTO dto = new AgentProfileDTO();
//         dto.agent = null;
//         dto.contactInfo = null;
//         dto.manager = null;
//         dto.teamMembers = new List<TeamMemberDTO>();
//         return dto;
//     }

//     /**
//      * Fetch team members reporting to the given manager.
//      * Security: WITH SECURITY_ENFORCED ensures FLS/sharing.
//      */
//     @AuraEnabled(cacheable=true)
//     public static List<TeamMemberDTO> getTeamMembers(Id managerId) {
//         List<TeamMemberDTO> result = new List<TeamMemberDTO>();
//         if (managerId == null) {
//             return result;
//         }
//         for (User u : [
//             SELECT Id, Name, Title
//             FROM User
//             WHERE ManagerId = :managerId
//             WITH SECURITY_ENFORCED
//             LIMIT 50
//         ]) {
//             result.add(new TeamMemberDTO(u.Id, u.Name, u.Title));
//         }
//         return result;
//     }

//    @AuraEnabled(cacheable=true)
//     public static AgentStatsDTO getLoggedInAgentStats() {

//         Id userId = UserInfo.getUserId();
//         AgentStatsDTO stats = new AgentStatsDTO();

//         User u = [
//             SELECT Name, Title, City, Country
//             FROM User
//             WHERE Id = :userId
//             LIMIT 1
//         ];

//         stats.name = u.Name;
//         stats.role = u.Title;   
//         stats.location = String.join(
//             new List<String>{
//                 u.City,
//                 u.Country
//             },
//             ', '
//         );

//         // 1️⃣ Leads
//         stats.leads = [
//             SELECT COUNT()
//             FROM Lead
//             WHERE OwnerId = :userId
//         ];

//         // 2️⃣ Deals + Revenue
//         AggregateResult oppAgg = [
//             SELECT 
//                 COUNT(Id) totalDeals,
//                 SUM(Amount) totalRevenue
//             FROM Opportunity
//             WHERE OwnerId = :userId
//             AND IsWon = true
//         ];

//         stats.deals   = (Integer) oppAgg.get('totalDeals');
//         stats.revenue = (Decimal) oppAgg.get('totalRevenue');

//         if (stats.revenue == null) {
//             stats.revenue = 0;
//         }

//         return stats;
//     }


//     // ================= DTO CLASSES =================

//     public class AgentProfileDTO {
//         @AuraEnabled public AgentDTO agent;
//         @AuraEnabled public ContactInfoDTO contactInfo;
//         @AuraEnabled public TeamMemberDTO manager;
//         @AuraEnabled public List<TeamMemberDTO> teamMembers;
//     }

//     //================== DTO FOR SALES AGENT HEADER=====
//     public class AgentStatsDTO {
//         @AuraEnabled public Integer leads;
//         @AuraEnabled public Integer deals;
//         @AuraEnabled public Decimal revenue;
//         @AuraEnabled public String name;
//         @AuraEnabled public String role;
//         @AuraEnabled public String location;
//     }

//     public class AgentDTO {
//         @AuraEnabled public Id id;
//         @AuraEnabled public String name;
//         @AuraEnabled public String role;
//         @AuraEnabled public String department;
//         @AuraEnabled public String email;   

//         public AgentDTO(Id id, String name, String role, String dept, String email) {
//             this.id = id;
//             this.name = name;
//             this.role = role;
//             this.department = dept;
//             this.email = email;
//         }
//     }
//     //============ DTO FOR SALES AGENT CONTACT==========
//     public class ContactInfoDTO {
//         @AuraEnabled public String email;
//         @AuraEnabled public String chat;
//         @AuraEnabled public String workLocation;
//         @AuraEnabled public String jobTitle;
//         @AuraEnabled public String department;
//         @AuraEnabled public String businessAddress;

//         public ContactInfoDTO(
//             String email,
//             String chat,
//             String location,
//             String job,
//             String dept,
//             String address
//         ) {
//             this.email = email;
//             this.chat = chat;
//             this.workLocation = location;
//             this.jobTitle = job;
//             this.department = dept;
//             this.businessAddress = address;
//         }
//     }
//     //====== DTO FOR SALES AGENT TEAM MEMBER=======
//     public class TeamMemberDTO {
//         @AuraEnabled public Id id;
//         @AuraEnabled public String name;
//         @AuraEnabled public String role;

//         public TeamMemberDTO(Id id, String name, String role) {
//             this.id = id;
//             this.name = name;
//             this.role = role;
//         }
//     }
// }