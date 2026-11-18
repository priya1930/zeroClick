/**
 * App branding for the ZeroClick React app, read from Custom Metadata so admins can change it
 * without a code change:
 *   - ZeroClick_Branding__mdt: app name, logo and default theme (the active record, "Default" first).
 *   - ZeroClick_Navigation_Item__mdt: the sidebar links, ordered by Sort Order.
 *
 * GET /services/apexrest/react/branding
 */
@RestResource(urlMapping='/react/branding/*')
global with sharing class BrandingRestController {

    private static final Pattern HEX_COLOR = Pattern.compile('^#[0-9a-fA-F]{6}$');
    private static final Set<String> MODES = new Set<String>{ 'dark', 'light', 'system' };

    global class Branding {
        public String appName = 'Zero Click';
        public String logoText = 'Z';
        public String logoUrl;
        public String themeColor;
        public String themeMode;
        public Boolean allowUserTheme = true;
        public List<NavigationItem> navigation = new List<NavigationItem>();
    }

    global class NavigationItem {
        public String label;
        public String path;
        public String icon;
        /** External links (https://) open in a new tab. */
        public Boolean external = false;
    }

    @HttpGet
    global static void get() {
        RestResponse res = RestContext.response;
        res.addHeader('Content-Type', 'application/json');
        try {
            res.statusCode = 200;
            res.responseBody = Blob.valueOf(JSON.serialize(build(
                ZeroClick_Branding__mdt.getAll().values(),
                ZeroClick_Navigation_Item__mdt.getAll().values()
            )));
        } catch (Exception e) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'message' => e.getMessage() }));
        }
    }

    @TestVisible
    private static Branding build(List<ZeroClick_Branding__mdt> brandings, List<ZeroClick_Navigation_Item__mdt> items) {
        Branding result = new Branding();

        ZeroClick_Branding__mdt chosen = null;
        for (ZeroClick_Branding__mdt row : brandings) {
            if (row.Is_Active__c != true) continue;
            if (chosen == null || row.DeveloperName == 'Default') chosen = row;
        }
        if (chosen != null) {
            if (String.isNotBlank(chosen.App_Name__c)) result.appName = chosen.App_Name__c.trim();
            if (String.isNotBlank(chosen.Logo_Text__c)) result.logoText = chosen.Logo_Text__c.trim().left(3);
            result.logoUrl = logoUrl(chosen.Logo_URL__c);
            String color = chosen.Theme_Color__c == null ? '' : chosen.Theme_Color__c.trim();
            if (HEX_COLOR.matcher(color).matches()) result.themeColor = color.toLowerCase();
            String mode = chosen.Theme_Mode__c == null ? '' : chosen.Theme_Mode__c.trim().toLowerCase();
            if (MODES.contains(mode)) result.themeMode = mode;
            result.allowUserTheme = chosen.Allow_User_Theme__c != false;
        }

        List<NavigationSort> sorted = new List<NavigationSort>();
        for (ZeroClick_Navigation_Item__mdt row : items) {
            if (row.Is_Active__c != true || String.isBlank(row.MasterLabel)) continue;
            String path = row.Path__c == null ? '' : row.Path__c.trim();
            Boolean external = path.startsWithIgnoreCase('https://');
            // Only app pages (/...) and https links: never javascript:, http: or other schemes.
            if (!external && !(path.startsWith('/') && !path.startsWith('//'))) continue;
            NavigationItem item = new NavigationItem();
            item.label = row.MasterLabel;
            item.path = path;
            item.icon = String.isBlank(row.Icon__c) ? null : row.Icon__c.trim();
            item.external = external;
            sorted.add(new NavigationSort(item, row.Sort_Order__c));
        }
        sorted.sort();
        for (NavigationSort entry : sorted) result.navigation.add(entry.item);
        return result;
    }

    /** https:// and /paths are used as given; any other value is a Static Resource name. */
    @TestVisible
    private static String logoUrl(String value) {
        String link = value == null ? '' : value.trim();
        if (String.isBlank(link)) return null;
        if (link.startsWithIgnoreCase('https://')) return link;
        if (link.startsWith('/') && !link.startsWith('//')) return URL.getOrgDomainUrl().toExternalForm() + link;
        if (Pattern.matches('^[A-Za-z][A-Za-z0-9_]*$', link)) {
            return URL.getOrgDomainUrl().toExternalForm() + '/resource/' + link;
        }
        return null;
    }

    private class NavigationSort implements Comparable {
        final NavigationItem item;
        final Decimal order;
        NavigationSort(NavigationItem item, Decimal order) {
            this.item = item;
            this.order = order == null ? 9999 : order;
        }
        public Integer compareTo(Object other) {
            NavigationSort that = (NavigationSort) other;
            if (order != that.order) return order < that.order ? -1 : 1;
            return item.label.compareTo(that.item.label);
        }
    }
}
