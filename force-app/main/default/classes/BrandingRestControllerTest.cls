@isTest
private class BrandingRestControllerTest {

    private static ZeroClick_Navigation_Item__mdt nav(String label, String path, String icon, Decimal order, Boolean active) {
        return new ZeroClick_Navigation_Item__mdt(
            MasterLabel = label, Path__c = path, Icon__c = icon, Sort_Order__c = order, Is_Active__c = active);
    }

    @isTest
    static void build_usesActiveDefaultRecordAndSortsLinks() {
        List<ZeroClick_Branding__mdt> brandings = new List<ZeroClick_Branding__mdt>{
            new ZeroClick_Branding__mdt(DeveloperName = 'Old', App_Name__c = 'Old', Is_Active__c = false),
            new ZeroClick_Branding__mdt(DeveloperName = 'Other', App_Name__c = 'Other', Is_Active__c = true),
            new ZeroClick_Branding__mdt(DeveloperName = 'Default', App_Name__c = ' Acme CRM ', Logo_Text__c = 'ACME',
                Theme_Color__c = '#0D9488', Theme_Mode__c = 'Light', Allow_User_Theme__c = false, Is_Active__c = true)
        };
        List<ZeroClick_Navigation_Item__mdt> items = new List<ZeroClick_Navigation_Item__mdt>{
            nav('Leads', '/leads', 'UsersRound', 20, true),
            nav('Dashboard', '/dashboard', 'LayoutDashboard', 10, true),
            nav('Hidden', '/hidden', 'Zap', 5, false),
            nav('Help', 'https://help.example.com', 'Globe', 30, true),
            nav('Bad', 'javascript:alert(1)', 'Zap', 1, true),
            nav('Insecure', 'http://example.com', 'Zap', 2, true),
            nav('No order', '/kanban', null, null, true)
        };

        BrandingRestController.Branding result = BrandingRestController.build(brandings, items);

        System.assertEquals('Acme CRM', result.appName);
        System.assertEquals('ACM', result.logoText);
        System.assertEquals('#0d9488', result.themeColor);
        System.assertEquals('light', result.themeMode);
        System.assertEquals(false, result.allowUserTheme);
        System.assertEquals(null, result.logoUrl);

        System.assertEquals(4, result.navigation.size());
        System.assertEquals('Dashboard', result.navigation[0].label);
        System.assertEquals('Leads', result.navigation[1].label);
        System.assertEquals('Help', result.navigation[2].label);
        System.assertEquals(true, result.navigation[2].external);
        System.assertEquals('No order', result.navigation[3].label);
        System.assertEquals(null, result.navigation[3].icon);
    }

    @isTest
    static void build_withoutRecords_returnsDefaults() {
        BrandingRestController.Branding result = BrandingRestController.build(
            new List<ZeroClick_Branding__mdt>(), new List<ZeroClick_Navigation_Item__mdt>());
        System.assertEquals('Zero Click', result.appName);
        System.assertEquals('Z', result.logoText);
        System.assertEquals(null, result.themeColor);
        System.assertEquals(null, result.themeMode);
        System.assertEquals(true, result.allowUserTheme);
        System.assertEquals(0, result.navigation.size());
    }

    @isTest
    static void build_ignoresInvalidThemeValues() {
        BrandingRestController.Branding result = BrandingRestController.build(
            new List<ZeroClick_Branding__mdt>{ new ZeroClick_Branding__mdt(DeveloperName = 'Default',
                Theme_Color__c = 'red', Theme_Mode__c = 'neon', Is_Active__c = true) },
            new List<ZeroClick_Navigation_Item__mdt>());
        System.assertEquals(null, result.themeColor);
        System.assertEquals(null, result.themeMode);
    }

    @isTest
    static void logoUrl_acceptsHttpsPathsAndStaticResources() {
        String host = URL.getOrgDomainUrl().toExternalForm();
        System.assertEquals('https://cdn.example.com/logo.png', BrandingRestController.logoUrl('https://cdn.example.com/logo.png'));
        System.assertEquals(host + '/resource/ZeroClickLogo', BrandingRestController.logoUrl('ZeroClickLogo'));
        System.assertEquals(host + '/img/logo.png', BrandingRestController.logoUrl('/img/logo.png'));
        System.assertEquals(null, BrandingRestController.logoUrl('javascript:alert(1)'));
        System.assertEquals(null, BrandingRestController.logoUrl('//evil.example.com/x.png'));
        System.assertEquals(null, BrandingRestController.logoUrl('http://example.com/logo.png'));
        System.assertEquals(null, BrandingRestController.logoUrl('  '));
    }

    @isTest
    static void get_returnsJson() {
        RestContext.request = new RestRequest();
        RestContext.request.requestURI = '/services/apexrest/react/branding';
        RestContext.request.httpMethod = 'GET';
        RestContext.response = new RestResponse();

        BrandingRestController.get();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(RestContext.response.responseBody.toString());
        System.assert(body.containsKey('appName'));
        System.assert(body.containsKey('navigation'));
    }
}
