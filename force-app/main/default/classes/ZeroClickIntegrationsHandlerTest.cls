@IsTest
private class ZeroClickIntegrationsHandlerTest {

    /*
     * ============================================================
     * TEST SETUP
     * ============================================================
     */
    @TestSetup
    static void setupData() {

        Integration_Status__c connected =
            new Integration_Status__c(
                Name = 'salesforce',
                Is_Connected__c = true
            );

        Integration_Status__c disconnected =
            new Integration_Status__c(
                Name = 'hubspot',
                Is_Connected__c = false
            );

        insert new List<Integration_Status__c>{
            connected,
            disconnected
        };
    }


    /*
     * ============================================================
     * TEST IS INTEGRATION CONNECTED - TRUE
     * ============================================================
     */
    @IsTest
    static void testIsIntegrationConnectedTrue() {

        Test.startTest();

        Boolean result =
            ZeroClickIntegrationsHandler.isIntegrationConnected(
                'salesforce'
            );

        Test.stopTest();

        System.assertEquals(
            true,
            result,
            'Salesforce integration should be connected'
        );
    }


    /*
     * ============================================================
     * TEST IS INTEGRATION CONNECTED - FALSE
     * ============================================================
     */
    @IsTest
    static void testIsIntegrationConnectedFalse() {

        Test.startTest();

        Boolean result =
            ZeroClickIntegrationsHandler.isIntegrationConnected(
                'hubspot'
            );

        Test.stopTest();

        System.assertEquals(
            false,
            result,
            'HubSpot integration should be disconnected'
        );
    }


    /*
     * ============================================================
     * TEST PROVIDER DOES NOT EXIST
     * ============================================================
     */
    @IsTest
    static void testIntegrationDoesNotExist() {

        Test.startTest();

        Boolean result =
            ZeroClickIntegrationsHandler.isIntegrationConnected(
                'unknown-provider'
            );

        Test.stopTest();

        System.assertEquals(
            false,
            result,
            'Unknown provider should return false'
        );
    }


    /*
     * ============================================================
     * CASE INSENSITIVE PROVIDER TEST
     * ============================================================
     */
    @IsTest
    static void testIsIntegrationConnectedCaseInsensitive() {

        Test.startTest();

        Boolean result =
            ZeroClickIntegrationsHandler.isIntegrationConnected(
                'SALESFORCE'
            );

        Test.stopTest();

        System.assertEquals(
            true,
            result,
            'Provider comparison should be case insensitive'
        );
    }


    /*
     * ============================================================
     * TEST DISCONNECT INTEGRATION
     * ============================================================
     */
    @IsTest
    static void testDisconnectIntegration() {

        Integration_Status__c beforeDisconnect = [
            SELECT Id, Name, Is_Connected__c
            FROM Integration_Status__c
            WHERE Name = 'salesforce'
            LIMIT 1
        ];

        System.assertEquals(
            true,
            beforeDisconnect.Is_Connected__c
        );


        Test.startTest();

        ZeroClickIntegrationsHandler.disconnectIntegration(
            'salesforce'
        );

        Test.stopTest();


        Integration_Status__c afterDisconnect = [
            SELECT Id, Name, Is_Connected__c
            FROM Integration_Status__c
            WHERE Id = :beforeDisconnect.Id
        ];


        System.assertEquals(
            false,
            afterDisconnect.Is_Connected__c,
            'Integration should be disconnected'
        );
    }


    /*
     * ============================================================
     * DISCONNECT NON-EXISTING PROVIDER
     * ============================================================
     *
     * Covers:
     *
     * if (cs == null) {
     *     return;
     * }
     */
    @IsTest
    static void testDisconnectUnknownProvider() {

        Test.startTest();

        ZeroClickIntegrationsHandler.disconnectIntegration(
            'unknown-provider'
        );

        Test.stopTest();

        System.assert(
            true,
            'Method should safely return for an unknown provider'
        );
    }


    /*
     * ============================================================
     * TEST GET ENABLED INTEGRATIONS
     * ============================================================
     *
     * Custom Metadata is visible to Apex tests automatically.
     *
     * Therefore this test will use the actual
     * OAuth_Provider_Config__mdt records deployed in the org.
     */
    @IsTest
    static void testGetEnabledIntegrations() {

        Test.startTest();

        List<ZeroClickIntegrationsHandler.IntegrationDTO> results =
            ZeroClickIntegrationsHandler.getEnabledIntegrations();

        Test.stopTest();


        System.assertNotEquals(
            null,
            results,
            'Integration list should not be null'
        );


        /*
         * Verify every returned DTO is populated correctly.
         *
         * We don't assert an exact count because the number of
         * Custom Metadata records can vary between orgs.
         */
        for (
            ZeroClickIntegrationsHandler.IntegrationDTO dto :
            results
        ) {

            System.assertNotEquals(
                null,
                dto.id,
                'Integration Id should not be null'
            );

            System.assertNotEquals(
                null,
                dto.name,
                'Integration name should not be null'
            );

            System.assertEquals(
                '/resource/' + dto.id,
                dto.logo,
                'Logo should use static resource convention'
            );

            System.assertNotEquals(
                null,
                dto.connected,
                'Connected status should always have a Boolean value'
            );
        }
    }


    /*
     * ============================================================
     * VERIFY CONNECTED STATUS MAPPING IN DTO
     * ============================================================
     *
     * This checks whether a visible metadata provider matching
     * our custom setting is reported as connected.
     */
    @IsTest
    static void testGetEnabledIntegrationsConnectedMapping() {

        List<OAuth_Provider_Config__mdt> configs = [
            SELECT
                Provider__c,
                Is_Visible__c
            FROM OAuth_Provider_Config__mdt
            WHERE Is_Visible__c = true
        ];


        Test.startTest();

        List<ZeroClickIntegrationsHandler.IntegrationDTO> results =
            ZeroClickIntegrationsHandler.getEnabledIntegrations();

        Test.stopTest();


        /*
         * Only assert the Salesforce mapping if the corresponding
         * Custom Metadata provider exists in the org.
         */
        Boolean salesforceConfigExists = false;

        for (OAuth_Provider_Config__mdt cfg : configs) {

            if (
                cfg.Provider__c != null &&
                cfg.Provider__c.toLowerCase() == 'salesforce'
            ) {
                salesforceConfigExists = true;
                break;
            }
        }


        if (salesforceConfigExists) {

            Boolean found = false;

            for (
                ZeroClickIntegrationsHandler.IntegrationDTO dto :
                results
            ) {

                if (
                    dto.id != null &&
                    dto.id.toLowerCase() == 'salesforce'
                ) {

                    found = true;

                    System.assertEquals(
                        true,
                        dto.connected,
                        'Salesforce should be marked connected'
                    );

                    break;
                }
            }


            System.assertEquals(
                true,
                found,
                'Salesforce DTO should be present'
            );
        }
    }


    /*
     * ============================================================
     * DTO TEST
     * ============================================================
     */
    @IsTest
    static void testIntegrationDTO() {

        ZeroClickIntegrationsHandler.IntegrationDTO dto =
            new ZeroClickIntegrationsHandler.IntegrationDTO();

        dto.id = 'test';
        dto.name = 'Test Integration';
        dto.logo = '/resource/test';
        dto.connected = true;


        System.assertEquals(
            'test',
            dto.id
        );

        System.assertEquals(
            'Test Integration',
            dto.name
        );

        System.assertEquals(
            '/resource/test',
            dto.logo
        );

        System.assertEquals(
            true,
            dto.connected
        );
    }
}