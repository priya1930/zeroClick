@IsTest
private class SalesAgentProfileControllerTest {

    /*
     * ============================================================
     * TEST SETUP
     * ============================================================
     */
    @TestSetup
    static void setupData() {

        Profile profileRecord = [
            SELECT Id
            FROM Profile
            WHERE Id = :UserInfo.getProfileId()
            LIMIT 1
        ];

        String uniqueKey = String.valueOf(DateTime.now().getTime());

        /*
         * Manager / Sales Agent
         */
        User managerUser = new User(
            FirstName = 'Test',
            LastName = 'Sales Manager',
            Alias = 'tsmgr',
            Email = 'manager' + uniqueKey + '@test.com',
            Username = 'manager' + uniqueKey + '@test.com',
            CommunityNickname = 'manager' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = profileRecord.Id,

            Title = 'Sales Manager',
            Department = 'Sales',
            City = 'Delhi',
            Country = 'India',

            LinkedIn__c = 'https://linkedin.com/in/testmanager',
            Designation__c = 'Senior Sales Manager',
            UserId__c = 'EMP001',

            Startworkinghours__c =
                Datetime.newInstance(
                    Date.today(),
                    Time.newInstance(9, 0, 0, 0)
                ),

            Endingworkinghours__c =
                Time.newInstance(18, 0, 0, 0)
        );

        insert managerUser;


        /*
         * Team Member 1
         */
        User teamMember1 = new User(
            FirstName = 'Aman',
            LastName = 'Sharma',
            Alias = 'aman',
            Email = 'aman' + uniqueKey + '@test.com',
            Username = 'aman' + uniqueKey + '@test.com',
            CommunityNickname = 'aman' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = profileRecord.Id,

            ManagerId = managerUser.Id,
            Title = 'Sales Executive',
            Department = 'Sales'
        );


        /*
         * Team Member 2
         */
        User teamMember2 = new User(
            FirstName = 'Rahul',
            LastName = 'Verma',
            Alias = 'rahul',
            Email = 'rahul' + uniqueKey + '@test.com',
            Username = 'rahul' + uniqueKey + '@test.com',
            CommunityNickname = 'rahul' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = profileRecord.Id,

            ManagerId = managerUser.Id,
            Title = 'Account Executive',
            Department = 'Sales'
        );


        insert new List<User>{
            teamMember1,
            teamMember2
        };
    }


    /*
     * ============================================================
     * HELPER
     * ============================================================
     */
    private static User getManagerUser() {

        return [
            SELECT
                Id,
                Name,
                Title,
                Department,
                City,
                Country,
                LinkedIn__c,
                Designation__c,
                UserId__c,
                Startworkinghours__c,
                Endingworkinghours__c
            FROM User
            WHERE FirstName = 'Test'
            AND LastName = 'Sales Manager'
            LIMIT 1
        ];
    }


    /*
     * ============================================================
     * TEST getAgentProfile()
     * ============================================================
     */
    @IsTest
    static void testGetAgentProfile() {

        User managerUser = getManagerUser();

        Test.startTest();

        SalesAgentProfileController.AgentProfileDTO result =
            SalesAgentProfileController.getAgentProfile(
                managerUser.Id
            );

        Test.stopTest();


        System.assertNotEquals(
            null,
            result,
            'AgentProfileDTO should not be null'
        );


        System.assertEquals(
            null,
            result.agent,
            'Agent should currently be null'
        );


        System.assertEquals(
            null,
            result.contactInfo,
            'Contact info should currently be null'
        );


        System.assertEquals(
            null,
            result.manager,
            'Manager should currently be null'
        );


        System.assertNotEquals(
            null,
            result.teamMembers,
            'Team members list should be initialized'
        );


        System.assertEquals(
            0,
            result.teamMembers.size(),
            'Backward compatibility method should return empty team list'
        );
    }


    /*
     * ============================================================
     * TEST getTeamMembers() - NULL MANAGER
     * ============================================================
     */
    @IsTest
    static void testGetTeamMembersNullManager() {

        Test.startTest();

        List<SalesAgentProfileController.TeamMemberDTO> result =
            SalesAgentProfileController.getTeamMembers(null);

        Test.stopTest();


        System.assertNotEquals(
            null,
            result
        );


        System.assertEquals(
            0,
            result.size(),
            'Null manager should return empty list'
        );
    }


    /*
     * ============================================================
     * TEST getTeamMembers()
     * ============================================================
     */
    @IsTest
    static void testGetTeamMembers() {

        User managerUser = getManagerUser();


        System.runAs(managerUser) {

            Test.startTest();

            List<SalesAgentProfileController.TeamMemberDTO> result =
                SalesAgentProfileController.getTeamMembers(
                    managerUser.Id
                );

            Test.stopTest();


            System.assertEquals(
                2,
                result.size(),
                'Manager should have two direct reports'
            );


            Set<String> memberNames = new Set<String>();
            Set<String> memberRoles = new Set<String>();


            for (
                SalesAgentProfileController.TeamMemberDTO member :
                result
            ) {

                System.assertNotEquals(
                    null,
                    member.id
                );

                memberNames.add(member.name);
                memberRoles.add(member.role);
            }


            System.assert(
                memberNames.contains('Aman Sharma'),
                'Aman should be returned'
            );


            System.assert(
                memberNames.contains('Rahul Verma'),
                'Rahul should be returned'
            );


            System.assert(
                memberRoles.contains('Sales Executive')
            );


            System.assert(
                memberRoles.contains('Account Executive')
            );
        }
    }


    /*
     * ============================================================
     * TEST getLoggedInAgentStats()
     * WITH LEADS + WON OPPORTUNITIES
     * ============================================================
     */
    @IsTest
    static void testGetLoggedInAgentStats() {

        User managerUser = getManagerUser();


        /*
         * Create three Leads owned by manager.
         */
        insert new List<Lead>{

            new Lead(
                FirstName = 'Lead',
                LastName = 'One',
                Company = 'Company One',
                OwnerId = managerUser.Id
            ),

            new Lead(
                FirstName = 'Lead',
                LastName = 'Two',
                Company = 'Company Two',
                OwnerId = managerUser.Id
            ),

            new Lead(
                FirstName = 'Lead',
                LastName = 'Three',
                Company = 'Company Three',
                OwnerId = managerUser.Id
            )
        };


        /*
         * Dynamically get an actual Closed Won stage.
         */
        OpportunityStage wonStage = [
            SELECT MasterLabel
            FROM OpportunityStage
            WHERE IsWon = true
            LIMIT 1
        ];


        /*
         * Two won opportunities:
         *
         * 10,000 + 25,000 = 35,000
         */
        insert new List<Opportunity>{

            new Opportunity(
                Name = 'Won Deal One',
                StageName = wonStage.MasterLabel,
                CloseDate = Date.today(),
                Amount = 10000,
                OwnerId = managerUser.Id
            ),

            new Opportunity(
                Name = 'Won Deal Two',
                StageName = wonStage.MasterLabel,
                CloseDate = Date.today(),
                Amount = 25000,
                OwnerId = managerUser.Id
            )
        };


        System.runAs(managerUser) {

            Test.startTest();

            SalesAgentProfileController.AgentStatsDTO result =
                SalesAgentProfileController.getLoggedInAgentStats();

            Test.stopTest();


            System.assertNotEquals(
                null,
                result
            );


            /*
             * LEADS
             */
            System.assertEquals(
                3,
                result.leads,
                'Agent should have three Leads'
            );


            /*
             * DEALS
             */
            System.assertEquals(
                2,
                result.deals,
                'Agent should have two won deals'
            );


            /*
             * REVENUE
             */
            System.assertEquals(
                Decimal.valueOf('35000'),
                result.revenue,
                'Revenue should equal 35000'
            );


            /*
             * USER DETAILS
             */
            System.assertEquals(
                managerUser.Name,
                result.name
            );


            System.assertEquals(
                'Sales Manager',
                result.role
            );


            System.assertEquals(
                'Sales',
                result.department
            );


            System.assertEquals(
                'Delhi, India',
                result.location
            );


            /*
             * CUSTOM FIELDS
             */
            System.assertEquals(
                'https://linkedin.com/in/testmanager',
                result.linkedIn
            );


            System.assertEquals(
                'Senior Sales Manager',
                result.designation
            );


            System.assertEquals(
                'EMP001',
                result.userId
            );


            System.assertNotEquals(
                null,
                result.startWorkingHours
            );


            System.assertEquals(
                Time.newInstance(18, 0, 0, 0),
                result.endingWorkingHours
            );
        }
    }


    /*
     * ============================================================
     * TEST ZERO REVENUE BRANCH
     * ============================================================
     *
     * Covers:
     *
     * if (stats.revenue == null) {
     *     stats.revenue = 0;
     * }
     * ============================================================
     */
    @IsTest
    static void testGetLoggedInAgentStatsNoOpportunities() {

        User managerUser = getManagerUser();


        System.runAs(managerUser) {

            Test.startTest();

            SalesAgentProfileController.AgentStatsDTO result =
                SalesAgentProfileController.getLoggedInAgentStats();

            Test.stopTest();


            System.assertNotEquals(
                null,
                result
            );


            System.assertEquals(
                0,
                result.leads
            );


            System.assertEquals(
                0,
                result.deals
            );


            System.assertEquals(
                Decimal.valueOf('0'),
                result.revenue,
                'Null SUM(Amount) should be converted to zero'
            );
        }
    }


    /*
     * ============================================================
     * TEST AGENT DTO CONSTRUCTOR
     * ============================================================
     */
    @IsTest
    static void testAgentDTO() {

        Id currentUserId = UserInfo.getUserId();


        SalesAgentProfileController.AgentDTO dto =
            new SalesAgentProfileController.AgentDTO(
                currentUserId,
                'Test Agent',
                'Sales Executive',
                'Sales',
                'agent@test.com'
            );


        System.assertEquals(
            currentUserId,
            dto.id
        );


        System.assertEquals(
            'Test Agent',
            dto.name
        );


        System.assertEquals(
            'Sales Executive',
            dto.role
        );


        System.assertEquals(
            'Sales',
            dto.department
        );


        System.assertEquals(
            'agent@test.com',
            dto.email
        );
    }


    /*
     * ============================================================
     * TEST CONTACT INFO DTO
     * ============================================================
     */
    @IsTest
    static void testContactInfoDTO() {

        SalesAgentProfileController.ContactInfoDTO dto =
            new SalesAgentProfileController.ContactInfoDTO(
                'agent@test.com',
                'Available',
                'Delhi',
                'Sales Executive',
                'Sales',
                'Noida Office'
            );


        System.assertEquals(
            'agent@test.com',
            dto.email
        );


        System.assertEquals(
            'Available',
            dto.chat
        );


        System.assertEquals(
            'Delhi',
            dto.workLocation
        );


        System.assertEquals(
            'Sales Executive',
            dto.jobTitle
        );


        System.assertEquals(
            'Sales',
            dto.department
        );


        System.assertEquals(
            'Noida Office',
            dto.businessAddress
        );
    }


    /*
     * ============================================================
     * TEST TEAM MEMBER DTO
     * ============================================================
     */
    @IsTest
    static void testTeamMemberDTO() {

        Id currentUserId = UserInfo.getUserId();


        SalesAgentProfileController.TeamMemberDTO dto =
            new SalesAgentProfileController.TeamMemberDTO(
                currentUserId,
                'Test Member',
                'Account Executive'
            );


        System.assertEquals(
            currentUserId,
            dto.id
        );


        System.assertEquals(
            'Test Member',
            dto.name
        );


        System.assertEquals(
            'Account Executive',
            dto.role
        );
    }
}