@IsTest
private class OrganizationChartControllerTest {

    /*
     * ============================================================
     * TEST SETUP
     * ============================================================
     */
    @TestSetup
    static void setupUsers() {

        Profile p = [
            SELECT Id
            FROM Profile
            WHERE Id = :UserInfo.getProfileId()
            LIMIT 1
        ];

        String uniqueKey = String.valueOf(DateTime.now().getTime());

        UserRole ceoRole = new UserRole(
            Name = 'CEO Role ' + uniqueKey
        );

        UserRole managerRole = new UserRole(
            Name = 'Manager Role ' + uniqueKey
        );

        UserRole employeeRole = new UserRole(
            Name = 'Employee Role ' + uniqueKey
        );

        insert new List<UserRole>{
            ceoRole,
            managerRole,
            employeeRole
        };


        User ceo = new User(
            FirstName = 'John',
            LastName = 'CEO',
            Alias = 'jceo',
            Email = 'ceo' + uniqueKey + '@test.com',
            Username = 'ceo' + uniqueKey + '@test.com',
            CommunityNickname = 'ceo' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            UserRoleId = ceoRole.Id,
            Title = 'Chief Executive Officer',
            Department = 'Management',
            CompanyName = 'Test Company'
        );

        insert ceo;


        User manager = new User(
            FirstName = 'Sarah',
            LastName = 'Manager',
            Alias = 'smgr',
            Email = 'manager' + uniqueKey + '@test.com',
            Username = 'manager' + uniqueKey + '@test.com',
            CommunityNickname = 'manager' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            UserRoleId = managerRole.Id,
            ManagerId = ceo.Id,
            Title = 'Sales Manager',
            Department = 'Sales',
            CompanyName = 'Test Company'
        );

        insert manager;


        User employee = new User(
            FirstName = 'Alex',
            LastName = 'Employee',
            Alias = 'aemp',
            Email = 'employee' + uniqueKey + '@test.com',
            Username = 'employee' + uniqueKey + '@test.com',
            CommunityNickname = 'employee' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            UserRoleId = employeeRole.Id,
            ManagerId = manager.Id,
            Title = 'Sales Executive',
            Department = 'Sales',
            CompanyName = 'Test Company'
        );

        insert employee;


        User director = new User(
            FirstName = 'Robert',
            LastName = 'Director',
            Alias = 'rdir',
            Email = 'director' + uniqueKey + '@test.com',
            Username = 'director' + uniqueKey + '@test.com',
            CommunityNickname = 'director' + uniqueKey,
            TimeZoneSidKey = 'Asia/Kolkata',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            ProfileId = p.Id,
            UserRoleId = managerRole.Id,
            Title = 'Director',
            Department = 'Operations',
            CompanyName = 'Second Company'
        );

        insert director;
    }


    /*
     * ============================================================
     * TEST ORG TREE ROOT
     * ============================================================
     */
    @IsTest
    static void testGetOrgTreeRoot() {

        Test.startTest();

        OrganizationChartController.OrgNode root =
            OrganizationChartController.getOrgTree();

        Test.stopTest();

        System.assertNotEquals(
            null,
            root,
            'Root node should not be null'
        );

        System.assertEquals(
            'John CEO',
            root.name,
            'CEO should be selected as root node'
        );

        System.assertEquals(
            'Chief Executive Officer',
            root.title
        );

        System.assertEquals(
            'JC',
            root.initials,
            'Initials should be generated from first and last name'
        );

        System.assertEquals(
            'online',
            root.status
        );

        System.assertEquals(
            'Management',
            root.department
        );

        System.assertNotEquals(
            null,
            root.children
        );
    }


    /*
     * ============================================================
     * TEST HIERARCHY
     * ============================================================
     *
     * Expected:
     *
     * John CEO
     *   |
     *   +-- Sarah Manager
     *   |      |
     *   |      +-- Alex Employee
     *   |
     *   +-- Robert Director
     */
    @IsTest
    static void testHierarchyStructure() {

        OrganizationChartController.OrgNode root =
            OrganizationChartController.getOrgTree();

        System.assertNotEquals(
            null,
            root
        );

        OrganizationChartController.OrgNode managerNode;
        OrganizationChartController.OrgNode directorNode;

        for (
            OrganizationChartController.OrgNode child :
            root.children
        ) {

            if (child.name == 'Sarah Manager') {
                managerNode = child;
            }

            if (child.name == 'Robert Director') {
                directorNode = child;
            }
        }


        System.assertNotEquals(
            null,
            managerNode,
            'Manager should be a child of CEO'
        );

        System.assertNotEquals(
            null,
            directorNode,
            'Other top-level Director should be attached under CEO'
        );


        System.assertEquals(
            'Sales Manager',
            managerNode.title
        );

        System.assertEquals(
            'SM',
            managerNode.initials
        );


        System.assertEquals(
            1,
            managerNode.children.size(),
            'Manager should have one child'
        );


        System.assertEquals(
            'Alex Employee',
            managerNode.children[0].name
        );

        System.assertEquals(
            'Sales Executive',
            managerNode.children[0].title
        );

        System.assertEquals(
            'AE',
            managerNode.children[0].initials
        );
    }


    /*
     * ============================================================
     * TEST ROLE POPULATION
     * ============================================================
     */
    @IsTest
    static void testRolePopulation() {

        OrganizationChartController.OrgNode root =
            OrganizationChartController.getOrgTree();

        System.assertNotEquals(
            null,
            root.role,
            'Role should be populated'
        );

        System.assert(
            root.role.contains('CEO Role'),
            'CEO role should be returned'
        );


        OrganizationChartController.OrgNode managerNode;

        for (
            OrganizationChartController.OrgNode child :
            root.children
        ) {

            if (child.name == 'Sarah Manager') {
                managerNode = child;
                break;
            }
        }


        System.assertNotEquals(
            null,
            managerNode
        );

        System.assert(
            managerNode.role.contains('Manager Role')
        );
    }


    /*
     * ============================================================
     * TEST DEPARTMENT VALUES
     * ============================================================
     */
    @IsTest
    static void testDepartmentValues() {

        OrganizationChartController.OrgNode root =
            OrganizationChartController.getOrgTree();

        System.assertEquals(
            'Management',
            root.department
        );


        OrganizationChartController.OrgNode managerNode;

        for (
            OrganizationChartController.OrgNode child :
            root.children
        ) {

            if (child.name == 'Sarah Manager') {
                managerNode = child;
                break;
            }
        }


        System.assertEquals(
            'Sales',
            managerNode.department
        );
    }


    /*
     * ============================================================
     * TEST DIRECTOR ATTACHED AS TOP LEVEL
     * ============================================================
     */
    @IsTest
    static void testMultipleTopLevelNodes() {

        OrganizationChartController.OrgNode root =
            OrganizationChartController.getOrgTree();

        Boolean directorFound = false;

        for (
            OrganizationChartController.OrgNode child :
            root.children
        ) {

            if (child.name == 'Robert Director') {
                directorFound = true;

                System.assertEquals(
                    'Director',
                    child.title
                );

                System.assertEquals(
                    'RD',
                    child.initials
                );
            }
        }


        System.assertEquals(
            true,
            directorFound,
            'Top-level Director should be attached below CEO'
        );
    }


    /*
     * ============================================================
     * TEST ORGNODE CONSTRUCTOR
     * ============================================================
     */
    @IsTest
    static void testOrgNodeConstructor() {

        Id fakeId = UserInfo.getUserId();

        OrganizationChartController.OrgNode node =
            new OrganizationChartController.OrgNode(
                fakeId,
                'Test User',
                'Developer',
                'Developer Role',
                'TU',
                'Test Company',
                'online',
                'Engineering'
            );


        System.assertEquals(
            fakeId,
            node.id
        );

        System.assertEquals(
            'Test User',
            node.name
        );

        System.assertEquals(
            'Developer',
            node.title
        );

        System.assertEquals(
            'Developer Role',
            node.role
        );

        System.assertEquals(
            'TU',
            node.initials
        );

        System.assertEquals(
            'online',
            node.status
        );

        System.assertEquals(
            'Engineering',
            node.department
        );

        System.assertNotEquals(
            null,
            node.children
        );

        System.assertEquals(
            0,
            node.children.size()
        );
    }
}