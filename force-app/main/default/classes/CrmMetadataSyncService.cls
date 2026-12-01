/**
 * Class Name      : CrmMetadataSyncService
 * Author          : Yamini Sharma
 * Created Date    : Feb 6, 2026
 * Description     : Generic CRM metadata sync service with
 *                   automatic OAuth token refresh support
 *
 * Nov 13, 2026: field lists for the mapping screen only offer fields the CRM lets ZeroClick write
 *               (HubSpot read-only properties and Zoho read-only fields are left out) and carry each
 *               field's real type. HubSpot "Lead" shows HubSpot contact properties (leads are synced
 *               as contacts). Zoho uses module API names (Leads, Contacts...) and the data centre
 *               from the provider config. Monday reads up to 200 boards.
 */
public with sharing class CrmMetadataSyncService {

    // ================= CACHE =========================
    private static Map<String,String> mondayBoardCache = new Map<String,String>();

    // ================= PUBLIC METHODS =================

    @AuraEnabled
    public static List<String> fetchCrmFields(String provider, String objectName) {
        if (String.isBlank(provider) || String.isBlank(objectName)) return new List<String>();
        provider = provider.toLowerCase();

        try {
            String accessToken = OAuthTokenService.getValidAccessToken(provider);
            System.debug('CrmMetadataSyncService::1::access token found for ' + provider);
         //   System.debug('CrmMetadataSyncService::2::'+ fetchFields('hubspot', 'contact','asdfghjkl'));
            return fetchFields(provider, objectName, accessToken);
        } catch (CalloutException e) {
            if (isAuthError(e.getMessage())) {
                OAuthTokenService.TokenResponse refreshResponse = OAuthTokenService.refreshAccessToken(provider);
                List<String> result = fetchFields(provider, objectName, refreshResponse.accessToken);
                OAuthTokenService.saveAccessToken(provider, refreshResponse.accessToken);
                System.debug('CrmMetadataSyncService::3::'+ result);
                return result;
            }
            throw e;
        }
    }

    @AuraEnabled
    public static Map<String,String> fetchCrmFieldsWithTypes(String provider, String objectName) {
        if (String.isBlank(provider) || String.isBlank(objectName)) return new Map<String,String>();
        provider = provider.toLowerCase();

        try {
            String accessToken = OAuthTokenService.getValidAccessToken(provider);
            System.debug('CrmMetadataSyncService::4::access token found for ' + provider);
            return fetchFieldsWithTypesInternal(provider, objectName, accessToken);
        } catch (CalloutException e) {
            if (isAuthError(e.getMessage())) {
                OAuthTokenService.TokenResponse refreshResponse = OAuthTokenService.refreshAccessToken(provider);
                Map<String,String> result = fetchFieldsWithTypesInternal(provider, objectName, refreshResponse.accessToken);
                OAuthTokenService.saveAccessToken(provider, refreshResponse.accessToken);
                return result;
            }
            throw e;
        }
    }

    // ================= MONDAY BOARD RESOLVER (FIXED) =================

    public static String getMondayBoardId(String objectName, String token) {

        String key = objectName.toLowerCase().replaceAll('[^a-z]', '');

        Set<String> possibleKeys = new Set<String>{
            key,
            key + 's',
            key.endsWith('s') ? key.substring(0, key.length()-1) : key
        };

        System.debug('CrmMetadataSyncService::Possible keys::5::' + possibleKeys);

        // CACHE CHECK
        for (String k : possibleKeys) {
            if (mondayBoardCache.containsKey(k)) {
                System.debug('CrmMetadataSyncService::6::Cache hit → ' + mondayBoardCache.get(k));
                return mondayBoardCache.get(k);
            }
        }

        String query = 'query { boards (limit: 200) { id name } }';

        HttpResponse res = sendRequest( 'https://api.monday.com/v2','POST', token, '{"query":"' + query + '"}' );

        Map<String,Object> body = (Map<String,Object>) JSON.deserializeUntyped(res.getBody());
        List<Object> boards = (List<Object>) ((Map<String,Object>) body.get('data')).get('boards');

        String fallbackBoardId;

        for (Object b : boards) {
            Map<String,Object> board = (Map<String,Object>) b;

            String boardName = ((String) board.get('name')).toLowerCase();
            String normalizedBoard = boardName.replaceAll('[^a-z]', '');

            System.debug('CrmMetadataSyncService::Possible keys::7::Checking board:: ' + boardName);

            // 1. EXACT MATCH
            for (String k : possibleKeys) {
                if (normalizedBoard == k) {
                    mondayBoardCache.put(k, (String) board.get('id'));
                    return (String) board.get('id');
                }
            }

            // 2. SAFE CONTAINS MATCH (store fallback)
            for (String k : possibleKeys) {
                if (normalizedBoard.contains(k)) {
                    fallbackBoardId = (String) board.get('id');
                }
            }
        }

        // 3. USE FALLBACK IF FOUND
        if (fallbackBoardId != null) {
            System.debug('CrmMetadataSyncService::8::Using fallback match → ' + fallbackBoardId);
            return fallbackBoardId;
        }

        throw new CalloutException('No matching Monday board found for: ' + objectName);
    }

    // ================= FETCH FIELDS =================

    private static List<String> fetchFields(String provider, String objectName, String token) {

        if (provider == 'monday') {

            String boardId = getMondayBoardId(objectName, token);

            String query = 'query { boards(ids: ' + boardId + ') { columns { id title type } } }';

            HttpResponse res = sendRequest(
                'https://api.monday.com/v2',
                'POST',
                token,
                '{"query":"' + query + '"}'
            );

            System.debug('CrmMetadataSyncService::9::Monday response::'+res.getBody());

            Map<String,Object> body = (Map<String,Object>) JSON.deserializeUntyped(res.getBody());
            List<Object> boards = (List<Object>) ((Map<String,Object>) body.get('data')).get('boards');

            List<String> fields = new List<String>();

            for (Object b : boards) {
                Map<String,Object> board = (Map<String,Object>) b;
                List<Object> columns = (List<Object>) board.get('columns');

                for (Object col : columns) {
                    Map<String,Object> column = (Map<String,Object>) col;
                    fields.add((String) column.get('title'));
                }
            }

            return fields;
        }

        // ===== HUBSPOT / ZOHO =====
        Map<String,Object> config = getProviderConfig(provider, objectName, token);

        HttpResponse res = sendRequest(
            (String) config.get('endpoint'),
            (String) config.get('method'),
            (String) config.get('auth'),
            (String) config.get('body')
        );

        Map<String,Object> body = (Map<String,Object>) JSON.deserializeUntyped(res.getBody());
        System.debug('CrmMetadataSyncService::10::' + body);
        Object dataNode = navigatePath(body, (List<String>) config.get('jsonPath'));
        System.debug('CrmMetadataSyncService::11::' + dataNode);

        List<String> fields = new List<String>();
        for (Object obj : (List<Object>) dataNode) {
            Map<String,Object> record = (Map<String,Object>) obj;
            String label = (String) record.get((String) config.get('labelKey'));
            if (String.isNotBlank(label) && isWritable(record)) fields.add(label);
        }

        return fields;
    }

    // ================= FETCH FIELDS WITH TYPES =================

    private static Map<String,String> fetchFieldsWithTypesInternal(String provider, String objectName, String token) {
        System.debug('fetchFieldsWithTypesInternal');
        if (provider == 'monday') {

            String boardId = getMondayBoardId(objectName, token);

            String query = 'query { boards(ids: ' + boardId + ') { columns { id title type } } }';

            HttpResponse res = sendRequest( 'https://api.monday.com/v2','POST', token,'{"query":"' + query + '"}' );

            Map<String,Object> body = (Map<String,Object>) JSON.deserializeUntyped(res.getBody());
            System.debug('fetchFieldsWithTypesInternal body:::'+body);

            List<Object> boards = (List<Object>) ((Map<String,Object>) body.get('data')).get('boards');

            Map<String,String> fieldsWithTypes = new Map<String,String>();

            for (Object b : boards) {
                Map<String,Object> board = (Map<String,Object>) b;
                List<Object> columns = (List<Object>) board.get('columns');

                for (Object col : columns) {
                    Map<String,Object> column = (Map<String,Object>) col;

                    fieldsWithTypes.put((String) column.get('title'), (String) column.get('type'));
                }
            }

            return fieldsWithTypes;
        }

        // ===== HUBSPOT / ZOHO =====
        Map<String,Object> config = getProviderConfig(provider, objectName, token);
        System.debug('config endpoint::' + config.get('endpoint'));

        HttpResponse res = sendRequest(
            (String) config.get('endpoint'),
            (String) config.get('method'),
            (String) config.get('auth'),
            (String) config.get('body')
        );
        Map<String,Object> body = (Map<String,Object>) JSON.deserializeUntyped(res.getBody());
        Object dataNode = navigatePath(body, (List<String>) config.get('jsonPath'));

        Map<String,String> fieldsWithTypes = new Map<String,String>();

        for (Object obj : (List<Object>) dataNode) {
            Map<String,Object> record = (Map<String,Object>) obj;
            String label = (String) record.get((String) config.get('labelKey'));
            if (String.isNotBlank(label) && isWritable(record)) fieldsWithTypes.put(label, fieldType(record));
        }

        return fieldsWithTypes;
    }

    // ================= FETCH MONDAY RECORDS =================

    @AuraEnabled
    public static List<Map<String,Object>> fetchMondayRecords(String objectName) {

        String token = OAuthTokenService.getValidAccessToken('monday');
        String boardId = getMondayBoardId(objectName, token);

        String query = 'query { boards(ids: ' + boardId + ') { items_page(limit: 10) { items { id name column_values { id text value } } } } }';

        HttpResponse res = sendRequest(
            'https://api.monday.com/v2',
            'POST',
            token,
            '{"query":"' + query + '"}'
        );

        Map<String,Object> body = (Map<String,Object>) JSON.deserializeUntyped(res.getBody());

        List<Object> boards = (List<Object>) ((Map<String,Object>) body.get('data')).get('boards');
        Map<String,Object> board = (Map<String,Object>) boards[0];

        Map<String,Object> itemsPage = (Map<String,Object>) board.get('items_page');
        List<Object> items = (List<Object>) itemsPage.get('items');

        List<Map<String,Object>> result = new List<Map<String,Object>>();

        for (Object i : items) {
            Map<String,Object> item = (Map<String,Object>) i;

            Map<String,Object> record = new Map<String,Object>();
            record.put('name', item.get('name'));

            List<Object> cols = (List<Object>) item.get('column_values');
            for (Object c : cols) {
                Map<String,Object> col = (Map<String,Object>) c;
                record.put((String) col.get('id'), col.get('text'));
            }

            result.add(record);
        }

        return result;
    }

    // ================= PROVIDER CONFIG =================

    /** False for fields the CRM does not let ZeroClick write (HubSpot read-only properties, Zoho read-only fields). */
    private static Boolean isWritable(Map<String,Object> record) {
        Object modification = record.get('modificationMetadata');
        if (modification instanceof Map<String,Object>
            && ((Map<String,Object>) modification).get('readOnlyValue') == true) return false;
        if (record.get('calculated') == true) return false;
        if (record.get('read_only') == true || record.get('field_read_only') == true) return false;
        return true;
    }

    /** The CRM's own type name for a field (HubSpot "type", Zoho "data_type"); "text" when not given. */
    private static String fieldType(Map<String,Object> record) {
        Object type = record.get('data_type');
        if (type == null) type = record.get('type');
        return type == null ? 'text' : String.valueOf(type);
    }

    private static Map<String,Object> getProviderConfig(String provider, String objectName, String token) {
        System.debug('CrmMetadataSyncService::12::getProviderConfig objectName:::'+objectName);
        switch on provider {

            when 'hubspot' {
                return new Map<String,Object>{
                    // Leads are synced as HubSpot contacts, so a "Lead" target maps contact properties.
                    'endpoint' => 'https://api.hubapi.com/crm/v3/properties/' + CRMCalloutQueueable.hubSpotObjectType(objectName),
                    'method' => 'GET',
                    'auth' => 'Bearer ' + token,
                    'body' => null,
                    'jsonPath' => new List<String>{ 'results' },
                    'labelKey' => 'label'
                };
            }

            when 'zoho' {
                return new Map<String,Object>{
                    'endpoint' => CRMCalloutQueueable.zohoBase() + '/crm/v2/settings/fields?module='
                        + EncodingUtil.urlEncode(CRMCalloutQueueable.zohoModule(objectName), 'UTF-8')
                        + '&include=allowed_permissions_to_update',
                    'method' => 'GET',
                    'auth' => 'Zoho-oauthtoken ' + token,
                    'body' => null,
                    'jsonPath' => new List<String>{ 'fields' },
                    'labelKey' => 'field_label'
                };
            }

            when else {
                throw new CalloutException('Unsupported CRM: ' + provider);
            }
        }
    }

    // ================= COMMON =================

    private static Boolean isAuthError(String errorMsg) {
        if (String.isBlank(errorMsg)) return false;
        String msg = errorMsg.toLowerCase();
        return msg.contains('401') || msg.contains('unauthorized') || msg.contains('expired');
    }

    private static HttpResponse sendRequest(String endpoint, String method, String authHeader, String body) {
        HttpRequest req = new HttpRequest();
        req.setEndpoint(endpoint);
        req.setMethod(method);
        req.setHeader('Authorization', authHeader);

        if (method == 'POST') req.setHeader('Content-Type','application/json');
        if (!String.isBlank(body)) req.setBody(body);

        HttpResponse res = new Http().send(req);

        if (res.getStatusCode() == 401)
            throw new CalloutException('401_UNAUTHORIZED: ' + res.getBody());

        if (res.getStatusCode() >= 300)
            throw new CalloutException('Callout failed: ' + res.getStatus() + ' | ' + res.getBody());

        return res;
    }

    private static Object navigatePath(Map<String,Object> root, List<String> path) {
        Object current = root;
        for (String key : path) {
            if (current instanceof Map<String,Object>)
                current = ((Map<String,Object>) current).get(key);
            else
                throw new CalloutException('Invalid JSON structure at: ' + key);
        }
        return current;
    }
}