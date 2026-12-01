/**
 * Class Name      : CRMCalloutQueueable
 * Author          : Yamini Sharma
 * Created Date    : Feb 6, 2026
 * Last Modified On: Nov 13, 2026
 * Description     : Sends Salesforce record changes to the connected CRM: HubSpot, Monday.com, Zoho CRM.
 *
 * Oct 28, 2026 fix (HubSpot sync):
 *  - Processes every request passed by IntegrationSyncService (the list constructor was ignored before).
 *  - HubSpot: uses the v3 objects API, wraps values in {"properties": {...}}, turns mapped field
 *    labels (e.g. "First Name") into HubSpot internal names (e.g. "firstname"), and upserts
 *    contacts by email so a contact is not duplicated on every update.
 *  - On a 401 the access token is refreshed in memory; it is saved only after all callouts,
 *    because Salesforce blocks callouts after DML in the same transaction.
 *  - Failures are written to Generic_Log__c instead of only System.debug.
 *
 * Nov 13, 2026 (HubSpot, Monday, Zoho complete):
 *  - CRM_Sync_Link__c remembers the CRM record each Salesforce record was synced to: edits update
 *    that record, deletes remove it, and a record deleted in the CRM is created again.
 *  - HubSpot: Salesforce Leads go to HubSpot Contacts (HubSpot's Lead object needs a paid seat and
 *    must be tied to a contact); read-only HubSpot properties are skipped.
 *  - Monday.com: mapped column titles are turned into column ids, values are formatted per column
 *    type (email, phone, date, status, dropdown, checkbox, link...), the item gets a real name, and
 *    GraphQL variables are used so quotes in data cannot break the request.
 *  - Zoho CRM: records API (/crm/v2/{Module}) with field API names, typed values, upsert by Email
 *    for Leads and Contacts, Zoho-oauthtoken header and the data centre from the provider config.
 *  - Large batches are split: when the callout limit is near, the rest goes to a chained job.
 */
public class CRMCalloutQueueable implements Queueable, Database.AllowsCallouts {

    private static final String HUBSPOT_BASE = 'https://api.hubapi.com';
    private static final String MONDAY_API = 'https://api.monday.com/v2';
    private static final String MONDAY_API_VERSION = '2024-10';
    private static final String ZOHO_DEFAULT_BASE = 'https://www.zohoapis.in';

    /** Callouts kept free for the token refresh and the last request of a job. */
    private static final Integer CALLOUT_RESERVE = 6;

    private List<IntegrationSyncService.CRMCalloutRequest> requests;

    // Token state per provider for this transaction
    private Map<String, String> tokens = new Map<String, String>();
    private Set<String> refreshedProviders = new Set<String>();

    // Field metadata, read once per job: object/board/module -> (lower-case label or name -> entry)
    private Map<String, Map<String, String>> hubSpotPropertyCache = new Map<String, Map<String, String>>();
    private Map<String, Map<String, MondayColumn>> mondayColumnCache = new Map<String, Map<String, MondayColumn>>();
    private Map<String, String> mondayBoardCache = new Map<String, String>();
    private Map<String, Map<String, ZohoField>> zohoFieldCache = new Map<String, Map<String, ZohoField>>();

    // CRM record links: Link_Key__c -> CRM record id
    private Map<String, String> existingLinks = new Map<String, String>();
    private Map<String, CRM_Sync_Link__c> linksToSave = new Map<String, CRM_Sync_Link__c>();
    private Set<String> linksToDelete = new Set<String>();

    private List<Generic_Log__c> logs = new List<Generic_Log__c>();
    private List<IntegrationSyncService.CRMCalloutRequest> remaining = new List<IntegrationSyncService.CRMCalloutRequest>();

    @TestVisible private Integer successCount = 0;
    /** Tests run the job synchronously and must not chain another one. */
    @TestVisible private static Boolean allowChaining = !Test.isRunningTest();

    private class MondayColumn {
        String id;
        String title;
        String type;
        MondayColumn(String id, String title, String type) {
            this.id = id;
            this.title = title;
            this.type = type == null ? '' : type.toLowerCase();
        }
    }

    private class ZohoField {
        String apiName;
        String dataType;
        ZohoField(String apiName, String dataType) {
            this.apiName = apiName;
            this.dataType = dataType == null ? '' : dataType.toLowerCase();
        }
    }

    /** Outcome of one write: the CRM record id when the CRM returned one. */
    private class WriteResult {
        Boolean ok = false;
        String crmId;
        Boolean notFound = false;
    }

    public CRMCalloutQueueable(String provider, String crmObject, Map<String, Object> payload, String operation) {
        this.requests = new List<IntegrationSyncService.CRMCalloutRequest>{
            new IntegrationSyncService.CRMCalloutRequest(provider, crmObject, payload, operation)
        };
    }

    public CRMCalloutQueueable(List<IntegrationSyncService.CRMCalloutRequest> requests) {
        this.requests = requests == null ? new List<IntegrationSyncService.CRMCalloutRequest>() : requests;
    }

    public void execute(QueueableContext context) {
        loadLinks();
        for (Integer i = 0; i < requests.size(); i++) {
            IntegrationSyncService.CRMCalloutRequest request = requests[i];
            // Leave the rest for a chained job before running out of callouts.
            if (i > 0 && Limits.getCallouts() >= Limits.getLimitCallouts() - CALLOUT_RESERVE) {
                for (Integer j = i; j < requests.size(); j++) remaining.add(requests[j]);
                break;
            }
            try {
                processRequest(request);
            } catch (Exception e) {
                addLog('execute', e.getMessage(), e.getTypeName(), e.getStackTraceString(), request);
            }
        }
        finish();
    }

    // ================= ROUTING =================

    private void processRequest(IntegrationSyncService.CRMCalloutRequest request) {
        if (request == null || String.isBlank(request.provider)) {
            throw new CalloutException('Sync request has no CRM provider.');
        }
        String provider = request.provider.trim().toLowerCase();

        if (provider == 'monday') {
            handleMondayCallout(request);
        } else if (provider == 'hubspot') {
            handleHubSpotCallout(request);
        } else if (provider == 'zoho') {
            handleZohoCallout(request);
        } else {
            handleGenericCallout(request);
        }
    }

    // ================= RECORD LINKS =================

    private static String linkKey(IntegrationSyncService.CRMCalloutRequest request) {
        if (request == null || request.recordId == null || String.isBlank(request.provider)) return null;
        return (request.provider.trim().toLowerCase() + '|' + request.crmObject + '|' + request.recordId).left(255);
    }

    private void loadLinks() {
        Set<String> keys = new Set<String>();
        for (IntegrationSyncService.CRMCalloutRequest request : requests) {
            String key = linkKey(request);
            if (key != null) keys.add(key);
        }
        if (keys.isEmpty()) return;
        // CRM_Sync_Link__c is ZeroClick's own bookkeeping: users syncing records need no access to it.
        for (CRM_Sync_Link__c link : [
            SELECT Link_Key__c, CRM_Record_Id__c FROM CRM_Sync_Link__c WHERE Link_Key__c IN :keys WITH SYSTEM_MODE
        ]) {
            if (String.isNotBlank(link.CRM_Record_Id__c)) existingLinks.put(link.Link_Key__c, link.CRM_Record_Id__c);
        }
    }

    /** CRM record id this Salesforce record was synced to before, or null. */
    private String linkedId(IntegrationSyncService.CRMCalloutRequest request) {
        String key = linkKey(request);
        return key == null ? null : existingLinks.get(key);
    }

    private void rememberLink(IntegrationSyncService.CRMCalloutRequest request, String crmId) {
        String key = linkKey(request);
        if (key == null || String.isBlank(crmId)) return;
        existingLinks.put(key, crmId);
        linksToDelete.remove(key);
        linksToSave.put(key, new CRM_Sync_Link__c(
            Link_Key__c = key,
            Provider__c = request.provider.trim().toLowerCase(),
            Salesforce_Object__c = request.sfObject,
            Salesforce_Record_Id__c = request.recordId,
            CRM_Object__c = request.crmObject,
            CRM_Record_Id__c = crmId,
            Last_Synced_At__c = System.now()
        ));
    }

    private void forgetLink(IntegrationSyncService.CRMCalloutRequest request) {
        String key = linkKey(request);
        if (key == null) return;
        existingLinks.remove(key);
        linksToSave.remove(key);
        linksToDelete.add(key);
    }

    // ================= HUBSPOT =================

    /** HubSpot object type for a mapped CRM object. Leads are kept as HubSpot contacts. */
    public static String hubSpotObjectType(String crmObject) {
        String name = crmObject == null ? '' : crmObject.trim();
        if (name.equalsIgnoreCase('Lead') || name.equalsIgnoreCase('Leads')) return 'contacts';
        return transformCrmObject(name);
    }

    private void handleHubSpotCallout(IntegrationSyncService.CRMCalloutRequest request) {
        String objectType = hubSpotObjectType(request.crmObject);
        String existingId = linkedId(request);

        if (request.operation == 'DELETE') {
            if (existingId == null) return; // never synced, nothing to remove
            HttpResponse res = send('hubspot', HUBSPOT_BASE + '/crm/v3/objects/' + objectType + '/'
                + EncodingUtil.urlEncode(existingId, 'UTF-8'), 'DELETE', null, 'Bearer');
            if (res.getStatusCode() < 300 || res.getStatusCode() == 404) {
                forgetLink(request);
                successCount++;
            } else {
                checkResponse(res, 'handleHubSpotCallout', request);
            }
            return;
        }

        Map<String, String> propertyNames = getHubSpotProperties(objectType);
        Map<String, Object> properties = new Map<String, Object>();
        List<String> unmatched = new List<String>();

        if (request.payload != null) {
            for (String key : request.payload.keySet()) {
                if (String.isBlank(key)) continue;
                String internalName = propertyNames.get(key.trim().toLowerCase());
                if (internalName == null) {
                    unmatched.add(key);
                    continue;
                }
                Object value = request.payload.get(key);
                if (value == null) continue;
                properties.put(internalName, toHubSpotValue(value));
            }
        }

        if (!unmatched.isEmpty()) {
            addLog('handleHubSpotCallout',
                'Mapped field(s) not found or read-only in HubSpot ' + objectType + ': ' + String.join(unmatched, ', '),
                'MappingWarning', null, request);
        }
        if (properties.isEmpty()) {
            throw new CalloutException('No mapped values to send to HubSpot ' + objectType + '.');
        }

        // Known HubSpot record: update it (batch update is a POST, which Apex always supports).
        // If it was deleted in HubSpot, fall through and create it again.
        if (existingId != null) {
            HttpResponse res = send('hubspot', HUBSPOT_BASE + '/crm/v3/objects/' + objectType + '/batch/update', 'POST',
                JSON.serialize(new Map<String, Object>{ 'inputs' => new List<Object>{
                    new Map<String, Object>{ 'id' => existingId, 'properties' => properties } } }), 'Bearer');
            String detail = res.getBody() == null ? '' : res.getBody();
            Boolean notFound = res.getStatusCode() == 404
                || detail.containsIgnoreCase('OBJECT_NOT_FOUND') || detail.containsIgnoreCase('do not exist')
                || detail.containsIgnoreCase('does not exist');
            if (res.getStatusCode() < 300 && res.getStatusCode() != 207) {
                rememberLink(request, existingId);
                successCount++;
                return;
            }
            if (!notFound) {
                checkResponse(res, 'handleHubSpotCallout', request);
                return;
            }
        }

        HttpResponse res;
        Object email = properties.get('email');
        Boolean byEmail = objectType == 'contacts' && email != null && String.isNotBlank(String.valueOf(email));

        if (byEmail) {
            // Create or update the contact that has this email address
            Map<String, Object> input = new Map<String, Object>{
                'idProperty' => 'email',
                'id' => String.valueOf(email),
                'properties' => properties
            };
            res = send('hubspot', HUBSPOT_BASE + '/crm/v3/objects/contacts/batch/upsert', 'POST',
                JSON.serialize(new Map<String, Object>{ 'inputs' => new List<Object>{ input } }), 'Bearer');
        } else {
            res = send('hubspot', HUBSPOT_BASE + '/crm/v3/objects/' + objectType, 'POST',
                JSON.serialize(new Map<String, Object>{ 'properties' => properties }), 'Bearer');
        }

        if (checkResponse(res, 'handleHubSpotCallout', request)) {
            rememberLink(request, byEmail ? firstResultId(res) : bodyId(res));
        }
    }

    /** Reads the object's HubSpot properties once and indexes the writable ones by label and internal name. */
    private Map<String, String> getHubSpotProperties(String objectType) {
        if (hubSpotPropertyCache.containsKey(objectType)) {
            return hubSpotPropertyCache.get(objectType);
        }
        HttpResponse res = send('hubspot', HUBSPOT_BASE + '/crm/v3/properties/' + objectType, 'GET', null, 'Bearer');
        if (res.getStatusCode() >= 300) {
            throw new CalloutException('Could not read HubSpot ' + objectType + ' properties: '
                + res.getStatusCode() + ' ' + res.getBody());
        }

        Map<String, String> result = new Map<String, String>();
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        List<Object> items = body.get('results') instanceof List<Object>
            ? (List<Object>) body.get('results') : new List<Object>();

        for (Object item : items) {
            Map<String, Object> prop = (Map<String, Object>) item;
            String name = (String) prop.get('name');
            String label = (String) prop.get('label');
            Boolean readOnly = prop.get('modificationMetadata') instanceof Map<String, Object>
                && ((Map<String, Object>) prop.get('modificationMetadata')).get('readOnlyValue') == true;
            if (String.isBlank(name) || readOnly) continue;

            result.put(name.toLowerCase(), name);
            if (String.isNotBlank(label) && !result.containsKey(label.toLowerCase())) {
                result.put(label.toLowerCase(), name);
            }
        }
        hubSpotPropertyCache.put(objectType, result);
        return result;
    }

    private static Object toHubSpotValue(Object value) {
        if (value instanceof Datetime) return ((Datetime) value).getTime();
        if (value instanceof Date) {
            Date d = (Date) value;
            return Datetime.newInstanceGmt(d.year(), d.month(), d.day()).getTime();
        }
        return String.valueOf(value);
    }

    // ================= MONDAY.COM =================

    private void handleMondayCallout(IntegrationSyncService.CRMCalloutRequest request) {
        String existingId = linkedId(request);

        // Old callers passed the item id in the payload.
        Map<String, Object> payload = request.payload == null ? new Map<String, Object>() : request.payload.clone();
        if (existingId == null && payload.containsKey('mondayItemId') && payload.get('mondayItemId') != null) {
            existingId = String.valueOf(payload.get('mondayItemId'));
        }
        payload.remove('mondayItemId');

        if (request.operation == 'DELETE') {
            if (existingId == null) return;
            Map<String, Object> result = sendMondayRequest(
                'mutation ($item: ID!) { delete_item (item_id: $item) { id } }',
                new Map<String, Object>{ 'item' => existingId }, request, true);
            if (result != null) {
                forgetLink(request);
                successCount++;
            }
            return;
        }

        // Deleting needs only the item id; everything else needs the board and its columns.
        String boardId = mondayBoardId(request.crmObject);
        Map<String, MondayColumn> columns = mondayColumns(boardId);
        String itemName = null;
        Map<String, Object> columnValues = new Map<String, Object>();
        List<String> skipped = new List<String>();

        for (String key : payload.keySet()) {
            if (String.isBlank(key)) continue;
            Object value = payload.get(key);
            MondayColumn column = columns.get(key.trim().toLowerCase());

            // The item name: the board's "name" column, or a field mapped to "Name" / "Item".
            if ((column != null && column.type == 'name')
                || (column == null && (key.equalsIgnoreCase('Name') || key.equalsIgnoreCase('Item')))) {
                if (value != null) itemName = String.valueOf(value);
                continue;
            }
            if (column == null) {
                skipped.add(key);
                continue;
            }
            Object formatted = mondayValue(column, value);
            if (formatted === MONDAY_UNSUPPORTED) {
                skipped.add(key + ' (' + column.type + ')');
                continue;
            }
            columnValues.put(column.id, formatted);
        }

        if (!skipped.isEmpty()) {
            addLog('handleMondayCallout',
                'Mapped field(s) not found or not supported on the Monday board: ' + String.join(skipped, ', '),
                'MappingWarning', null, request);
        }
        if (String.isBlank(itemName)) itemName = String.isNotBlank(request.recordName) ? request.recordName : 'Salesforce record';

        if (existingId != null) {
            Map<String, Object> updateValues = columnValues.clone();
            updateValues.put('name', itemName);
            Map<String, Object> result = sendMondayRequest(
                'mutation ($board: ID!, $item: ID!, $cols: JSON!) { change_multiple_column_values '
                    + '(board_id: $board, item_id: $item, column_values: $cols, create_labels_if_missing: true) { id } }',
                new Map<String, Object>{ 'board' => boardId, 'item' => existingId, 'cols' => JSON.serialize(updateValues) },
                request, false);
            if (result != null) {
                rememberLink(request, existingId);
                successCount++;
                return;
            }
            if (!lastMondayNotFound) {
                return; // the error is logged; a missing item is created again below
            }
        }

        Map<String, Object> created = sendMondayRequest(
            'mutation ($board: ID!, $name: String!, $cols: JSON) { create_item '
                + '(board_id: $board, item_name: $name, column_values: $cols, create_labels_if_missing: true) { id } }',
            new Map<String, Object>{ 'board' => boardId, 'name' => itemName, 'cols' => JSON.serialize(columnValues) },
            request, true);
        if (created != null) {
            Object item = created.get('create_item');
            String itemId = item instanceof Map<String, Object> ? String.valueOf(((Map<String, Object>) item).get('id')) : null;
            rememberLink(request, itemId);
            successCount++;
        }
    }

    private static final Object MONDAY_UNSUPPORTED = new Map<String, Object>{ '__unsupported' => true };

    /** A Salesforce value in the JSON shape Monday expects for the column type. */
    private static Object mondayValue(MondayColumn column, Object value) {
        String type = column.type;
        if (value == null) return null; // clears the column
        String text = value instanceof Date ? formatDate((Date) value)
            : value instanceof Datetime ? formatDate(((Datetime) value).dateGmt())
            : String.valueOf(value);

        switch on type {
            when 'text', 'numbers', 'numeric' {
                return text;
            }
            when 'long_text', 'long-text' {
                return new Map<String, Object>{ 'text' => text };
            }
            when 'email' {
                return new Map<String, Object>{ 'email' => text, 'text' => text };
            }
            when 'phone' {
                return new Map<String, Object>{ 'phone' => text.replaceAll('[^0-9+]', ''), 'countryShortName' => '' };
            }
            when 'date' {
                return new Map<String, Object>{ 'date' => text.left(10) };
            }
            when 'status', 'color' {
                return new Map<String, Object>{ 'label' => text };
            }
            when 'dropdown' {
                List<String> labels = new List<String>();
                for (String part : text.split(';')) if (String.isNotBlank(part)) labels.add(part.trim());
                return new Map<String, Object>{ 'labels' => labels };
            }
            when 'checkbox', 'boolean' {
                Boolean checked = value instanceof Boolean ? (Boolean) value : text.equalsIgnoreCase('true');
                return checked ? new Map<String, Object>{ 'checked' => 'true' } : null;
            }
            when 'link' {
                String url = text.startsWithIgnoreCase('http') ? text : 'https://' + text;
                return new Map<String, Object>{ 'url' => url, 'text' => text };
            }
            when 'people', 'person', 'board_relation', 'dependency', 'file', 'formula', 'mirror', 'lookup',
                 'auto_number', 'creation_log', 'last_updated', 'item_id', 'subtasks', 'button', 'progress' {
                return MONDAY_UNSUPPORTED;
            }
            when else {
                return text;
            }
        }
    }

    private String mondayBoardId(String crmObject) {
        String key = crmObject == null ? '' : crmObject.toLowerCase();
        if (!mondayBoardCache.containsKey(key)) {
            mondayBoardCache.put(key, CrmMetadataSyncService.getMondayBoardId(crmObject, getToken('monday')));
        }
        return mondayBoardCache.get(key);
    }

    /** The board's columns, indexed by lower-case title and by id. */
    private Map<String, MondayColumn> mondayColumns(String boardId) {
        if (mondayColumnCache.containsKey(boardId)) return mondayColumnCache.get(boardId);

        Map<String, Object> data = sendMondayRequest(
            'query ($ids: [ID!]) { boards (ids: $ids) { columns { id title type } } }',
            new Map<String, Object>{ 'ids' => new List<String>{ boardId } }, null, false);
        if (data == null) throw new CalloutException('Could not read the columns of Monday board ' + boardId);

        Map<String, MondayColumn> result = new Map<String, MondayColumn>();
        List<Object> boards = data.get('boards') instanceof List<Object> ? (List<Object>) data.get('boards') : new List<Object>();
        for (Object b : boards) {
            Object cols = ((Map<String, Object>) b).get('columns');
            if (!(cols instanceof List<Object>)) continue;
            for (Object c : (List<Object>) cols) {
                Map<String, Object> col = (Map<String, Object>) c;
                MondayColumn column = new MondayColumn((String) col.get('id'), (String) col.get('title'), (String) col.get('type'));
                if (String.isNotBlank(column.title) && !result.containsKey(column.title.toLowerCase())) {
                    result.put(column.title.toLowerCase(), column);
                }
                if (String.isNotBlank(column.id) && !result.containsKey(column.id.toLowerCase())) {
                    result.put(column.id.toLowerCase(), column);
                }
            }
        }
        mondayColumnCache.put(boardId, result);
        return result;
    }

    private Boolean lastMondayNotFound = false;

    /**
     * Sends a Monday GraphQL request with variables. Returns the "data" object, or null when Monday
     * reported an error (logged when logErrors is true). Monday answers errors with HTTP 200 too.
     */
    private Map<String, Object> sendMondayRequest(String query, Map<String, Object> variables,
                                                  IntegrationSyncService.CRMCalloutRequest request, Boolean logErrors) {
        lastMondayNotFound = false;
        OAuth_Provider_Config__mdt cfg = getConfig('Monday');
        String endpoint = cfg != null && String.isNotBlank(cfg.API_Base_URL__c) ? cfg.API_Base_URL__c : MONDAY_API;
        if (!endpoint.endsWith('/v2')) endpoint = endpoint.removeEnd('/') + '/v2';

        String body = JSON.serialize(new Map<String, Object>{ 'query' => query, 'variables' => variables });
        HttpResponse res = send('monday', endpoint, 'POST', body, null);

        Map<String, Object> parsed;
        try {
            parsed = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        } catch (Exception e) {
            parsed = new Map<String, Object>();
        }
        Boolean hasErrors = res.getStatusCode() >= 300 || parsed.containsKey('errors') || parsed.containsKey('error_message')
            || parsed.containsKey('error_code');
        if (hasErrors) {
            String detail = res.getBody() == null ? '' : res.getBody();
            lastMondayNotFound = detail.containsIgnoreCase('not found') || detail.containsIgnoreCase('InvalidItemId')
                || detail.containsIgnoreCase('ResourceNotFound');
            if (logErrors || !lastMondayNotFound) {
                addLog('sendMondayRequest', 'Monday returned ' + res.getStatusCode() + ' with errors',
                    'CalloutError', detail, request);
            }
            return null;
        }
        Object data = parsed.get('data');
        return data instanceof Map<String, Object> ? (Map<String, Object>) data : new Map<String, Object>();
    }

    // ================= ZOHO CRM =================

    /** Zoho module API name for a mapped CRM object (Lead -> Leads). */
    public static String zohoModule(String crmObject) {
        String name = crmObject == null ? '' : crmObject.trim();
        switch on name.toLowerCase() {
            when 'lead', 'leads'       { return 'Leads'; }
            when 'contact', 'contacts' { return 'Contacts'; }
            when 'account', 'accounts', 'company', 'companies' { return 'Accounts'; }
            when 'deal', 'deals', 'opportunity', 'opportunities' { return 'Deals'; }
            when 'task', 'tasks'       { return 'Tasks'; }
            when else { return name.endsWith('s') ? name : name + 's'; }
        }
    }

    /** API host of the Zoho data centre the CRM account lives in (e.g. https://www.zohoapis.in). */
    public static String zohoBase() {
        OAuth_Provider_Config__mdt cfg = getConfig('Zoho');
        String base = cfg != null && String.isNotBlank(cfg.API_Base_URL__c) ? cfg.API_Base_URL__c : ZOHO_DEFAULT_BASE;
        base = base.removeEnd('/');
        // The config may hold just the host or a path below it.
        Integer crmPath = base.indexOf('/crm/');
        return crmPath > 0 ? base.left(crmPath) : base;
    }

    private void handleZohoCallout(IntegrationSyncService.CRMCalloutRequest request) {
        String module = zohoModule(request.crmObject);
        String moduleUrl = zohoBase() + '/crm/v2/' + module;
        String existingId = linkedId(request);

        if (request.operation == 'DELETE') {
            if (existingId == null) return;
            HttpResponse res = send('zoho', moduleUrl + '/' + EncodingUtil.urlEncode(existingId, 'UTF-8'),
                'DELETE', null, 'Zoho-oauthtoken');
            if (res.getStatusCode() < 300 || res.getStatusCode() == 404) {
                forgetLink(request);
                successCount++;
            } else {
                checkResponse(res, 'handleZohoCallout', request);
            }
            return;
        }

        Map<String, ZohoField> fields = getZohoFields(module);
        Map<String, Object> record = new Map<String, Object>();
        List<String> unmatched = new List<String>();

        if (request.payload != null) {
            for (String key : request.payload.keySet()) {
                if (String.isBlank(key)) continue;
                ZohoField field = fields.get(key.trim().toLowerCase());
                if (field == null) {
                    unmatched.add(key);
                    continue;
                }
                Object value = zohoValue(field, request.payload.get(key));
                if (value === ZOHO_UNSUPPORTED) {
                    unmatched.add(key + ' (' + field.dataType + ')');
                    continue;
                }
                record.put(field.apiName, value);
            }
        }

        if (!unmatched.isEmpty()) {
            addLog('handleZohoCallout',
                'Mapped field(s) not found, read-only or not supported in Zoho ' + module + ': ' + String.join(unmatched, ', '),
                'MappingWarning', null, request);
        }
        if (record.isEmpty()) {
            throw new CalloutException('No mapped values to send to Zoho ' + module + '.');
        }

        if (existingId != null) {
            WriteResult updated = zohoWrite(moduleUrl + '/' + EncodingUtil.urlEncode(existingId, 'UTF-8'), 'PUT',
                new Map<String, Object>{ 'data' => new List<Object>{ record } }, request);
            if (updated.ok) {
                rememberLink(request, existingId);
                return;
            }
            if (!updated.notFound) return; // logged; a record deleted in Zoho is created again below
        }

        Map<String, Object> body = new Map<String, Object>{ 'data' => new List<Object>{ record } };
        String url = moduleUrl;
        // Leads and Contacts with an email: update the Zoho record that has it instead of adding a duplicate.
        if ((module == 'Leads' || module == 'Contacts') && record.get('Email') != null) {
            url = moduleUrl + '/upsert';
            body.put('duplicate_check_fields', new List<String>{ 'Email' });
        }
        WriteResult created = zohoWrite(url, 'POST', body, request);
        if (created.ok) rememberLink(request, created.crmId);
    }

    /** Sends a Zoho records write and reads the per-record result Zoho returns. */
    private WriteResult zohoWrite(String url, String method, Map<String, Object> body,
                                  IntegrationSyncService.CRMCalloutRequest request) {
        WriteResult result = new WriteResult();
        HttpResponse res = send('zoho', url, method, JSON.serialize(body), 'Zoho-oauthtoken');
        String responseBody = res.getBody() == null ? '' : res.getBody();

        Map<String, Object> first;
        try {
            Map<String, Object> parsed = (Map<String, Object>) JSON.deserializeUntyped(responseBody);
            List<Object> data = parsed.get('data') instanceof List<Object> ? (List<Object>) parsed.get('data') : null;
            first = data != null && !data.isEmpty() ? (Map<String, Object>) data[0] : parsed;
        } catch (Exception e) {
            first = new Map<String, Object>();
        }

        String code = first.get('code') == null ? '' : String.valueOf(first.get('code'));
        Boolean ok = res.getStatusCode() < 300 && (code == 'SUCCESS' || code == '');
        if (ok) {
            Object details = first.get('details');
            if (details instanceof Map<String, Object>) {
                Object id = ((Map<String, Object>) details).get('id');
                result.crmId = id == null ? null : String.valueOf(id);
            }
            result.ok = true;
            successCount++;
        } else {
            result.notFound = res.getStatusCode() == 404 || code == 'INVALID_URL_PATTERN'
                || (code == 'INVALID_DATA' && responseBody.containsIgnoreCase('the id given seems to be invalid'));
            if (!result.notFound || method == 'POST') {
                addLog('handleZohoCallout', 'Zoho returned ' + res.getStatusCode() + (String.isBlank(code) ? '' : ' ' + code),
                    'CalloutError', responseBody, request);
            }
        }
        return result;
    }

    /** The module's Zoho fields, read once and indexed by lower-case label and API name; read-only fields are left out. */
    private Map<String, ZohoField> getZohoFields(String module) {
        if (zohoFieldCache.containsKey(module)) return zohoFieldCache.get(module);

        HttpResponse res = send('zoho', zohoBase() + '/crm/v2/settings/fields?module=' + EncodingUtil.urlEncode(module, 'UTF-8'),
            'GET', null, 'Zoho-oauthtoken');
        if (res.getStatusCode() >= 300) {
            throw new CalloutException('Could not read Zoho ' + module + ' fields: ' + res.getStatusCode() + ' ' + res.getBody());
        }

        Map<String, ZohoField> result = new Map<String, ZohoField>();
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        List<Object> items = body.get('fields') instanceof List<Object> ? (List<Object>) body.get('fields') : new List<Object>();
        for (Object item : items) {
            Map<String, Object> f = (Map<String, Object>) item;
            if (f.get('read_only') == true || f.get('field_read_only') == true) continue;
            String apiName = (String) f.get('api_name');
            String label = (String) f.get('field_label');
            if (String.isBlank(apiName)) apiName = label;
            if (String.isBlank(apiName)) continue;
            ZohoField field = new ZohoField(apiName, (String) f.get('data_type'));
            result.put(apiName.toLowerCase(), field);
            if (String.isNotBlank(label) && !result.containsKey(label.toLowerCase())) result.put(label.toLowerCase(), field);
        }
        zohoFieldCache.put(module, result);
        return result;
    }

    private static final Object ZOHO_UNSUPPORTED = new Map<String, Object>{ '__unsupported' => true };

    /** A Salesforce value in the type Zoho expects for the field. */
    private static Object zohoValue(ZohoField field, Object value) {
        if (value == null) return null;
        String type = field.dataType;
        switch on type {
            when 'date' {
                if (value instanceof Date) return formatDate((Date) value);
                if (value instanceof Datetime) return formatDate(((Datetime) value).dateGmt());
                return String.valueOf(value).left(10);
            }
            when 'datetime' {
                Datetime dt = value instanceof Datetime ? (Datetime) value
                    : value instanceof Date ? Datetime.newInstanceGmt(((Date) value).year(), ((Date) value).month(), ((Date) value).day())
                    : null;
                return dt == null ? String.valueOf(value) : dt.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss') + '+00:00';
            }
            when 'boolean' {
                return value instanceof Boolean ? value : String.valueOf(value).equalsIgnoreCase('true');
            }
            when 'integer', 'bigint', 'autonumber' {
                try { return Long.valueOf(String.valueOf(value).split('\\.')[0]); } catch (Exception e) { return String.valueOf(value); }
            }
            when 'double', 'currency', 'decimal', 'percent' {
                try { return Decimal.valueOf(String.valueOf(value)); } catch (Exception e) { return String.valueOf(value); }
            }
            when 'multiselectpicklist', 'multiselectlookup' {
                List<String> items = new List<String>();
                for (String part : String.valueOf(value).split(';')) if (String.isNotBlank(part)) items.add(part.trim());
                return items;
            }
            when 'lookup', 'ownerlookup', 'userlookup', 'fileupload', 'imageupload', 'profileimage', 'formula', 'subform' {
                return ZOHO_UNSUPPORTED;
            }
            when else {
                return String.valueOf(value);
            }
        }
    }

    // ================= GENERIC REST (other providers) =================

    private void handleGenericCallout(IntegrationSyncService.CRMCalloutRequest request) {
        if (request.operation == 'DELETE') return; // no record id to delete with
        OAuth_Provider_Config__mdt cfg = getConfig(request.provider);
        if (cfg == null) {
            throw new CalloutException('No OAuth_Provider_Config__mdt record for ' + request.provider);
        }
        String endpoint = cfg.API_Base_URL__c + '/' + transformCrmObject(request.crmObject);
        String method = String.isBlank(cfg.HTTP_Method__c) ? 'POST' : cfg.HTTP_Method__c;

        HttpResponse res = send(request.provider.toLowerCase(), endpoint, method,
            JSON.serialize(request.payload), cfg.Auth_Header_Prefix__c);
        checkResponse(res, 'handleGenericCallout', request);
    }

    // ================= HTTP + TOKENS =================

    /**
     * Sends the request with the provider's token. On a 401 it refreshes the token once
     * (a callout, no DML) and retries. The new token is saved later in finish().
     */
    private HttpResponse send(String provider, String endpoint, String method, String body, String authPrefix) {
        HttpResponse res = sendOnce(endpoint, method, body, authHeader(authPrefix, getToken(provider)), provider);

        if (res.getStatusCode() == 401 && !refreshedProviders.contains(provider)) {
            OAuthTokenService.TokenResponse refreshed = OAuthTokenService.refreshAccessToken(provider);
            tokens.put(provider, refreshed.accessToken);
            refreshedProviders.add(provider);
            res = sendOnce(endpoint, method, body, authHeader(authPrefix, refreshed.accessToken), provider);
        }
        return res;
    }

    private static HttpResponse sendOnce(String endpoint, String method, String body, String auth, String provider) {
        HttpRequest req = new HttpRequest();
        req.setEndpoint(endpoint);
        req.setMethod(method);
        req.setTimeout(30000);
        req.setHeader('Authorization', auth);
        req.setHeader('Accept', 'application/json');
        if (provider == 'monday') req.setHeader('API-Version', MONDAY_API_VERSION);
        if (body != null) {
            req.setHeader('Content-Type', 'application/json');
            req.setBody(body);
        }
        return new Http().send(req);
    }

    private static String authHeader(String prefix, String token) {
        return String.isBlank(prefix) ? token : prefix + ' ' + token;
    }

    private String getToken(String provider) {
        if (!tokens.containsKey(provider)) {
            String token;
            try {
                token = OAuthTokenService.getValidAccessToken(provider);
            } catch (Exception e) {
                // No stored access token: try to get one from the refresh token
                OAuthTokenService.TokenResponse refreshed = OAuthTokenService.refreshAccessToken(provider);
                token = refreshed.accessToken;
                refreshedProviders.add(provider);
            }
            tokens.put(provider, token);
        }
        return tokens.get(provider);
    }

    private static OAuth_Provider_Config__mdt getConfig(String provider) {
        for (OAuth_Provider_Config__mdt cfg : OAuth_Provider_Config__mdt.getAll().values()) {
            if (cfg.DeveloperName.equalsIgnoreCase(provider)
                || (cfg.Provider__c != null && cfg.Provider__c.equalsIgnoreCase(provider))) {
                return cfg;
            }
        }
        return null;
    }

    /** Logs a non-2xx response; returns true when the CRM accepted the request. */
    private Boolean checkResponse(HttpResponse res, String method, IntegrationSyncService.CRMCalloutRequest request) {
        System.debug('CRM Response: ' + res.getStatusCode() + ' ' + res.getBody());
        // 207 = HubSpot batch call where the record itself failed.
        if (res.getStatusCode() >= 300 || res.getStatusCode() == 207) {
            addLog(method, 'CRM returned ' + res.getStatusCode() + ' ' + res.getStatus(),
                'CalloutError', res.getBody(), request);
            return false;
        }
        successCount++;
        return true;
    }

    /** "id" of a HubSpot single-object response. */
    private static String bodyId(HttpResponse res) {
        try {
            Object id = ((Map<String, Object>) JSON.deserializeUntyped(res.getBody())).get('id');
            return id == null ? null : String.valueOf(id);
        } catch (Exception e) {
            return null;
        }
    }

    /** Id of the first record in a HubSpot batch response. */
    private static String firstResultId(HttpResponse res) {
        try {
            Object results = ((Map<String, Object>) JSON.deserializeUntyped(res.getBody())).get('results');
            if (results instanceof List<Object> && !((List<Object>) results).isEmpty()) {
                Object id = ((Map<String, Object>) ((List<Object>) results)[0]).get('id');
                return id == null ? null : String.valueOf(id);
            }
        } catch (Exception e) {
            System.debug('CRMCalloutQueueable: could not read the HubSpot batch id: ' + e.getMessage());
        }
        return null;
    }

    private static String formatDate(Date d) {
        return Datetime.newInstanceGmt(d.year(), d.month(), d.day()).formatGmt('yyyy-MM-dd');
    }

    // ================= FINISH: DML AFTER ALL CALLOUTS =================

    private void finish() {
        for (String provider : refreshedProviders) {
            try {
                String token = tokens.get(provider);
                if (String.isNotBlank(token)) OAuthTokenService.saveAccessToken(provider, token);
            } catch (Exception e) {
                addLog('finish', 'Could not save refreshed token: ' + e.getMessage(), e.getTypeName(), null, null);
            }
        }
        if (!linksToSave.isEmpty()) {
            try {
                Database.upsert(linksToSave.values(), CRM_Sync_Link__c.Link_Key__c, true, AccessLevel.SYSTEM_MODE);
            } catch (Exception e) {
                addLog('finish', 'Could not save CRM record links: ' + e.getMessage(), e.getTypeName(), null, null);
            }
        }
        if (!linksToDelete.isEmpty()) {
            try {
                Database.delete([SELECT Id FROM CRM_Sync_Link__c WHERE Link_Key__c IN :linksToDelete WITH SYSTEM_MODE],
                    true, AccessLevel.SYSTEM_MODE);
            } catch (Exception e) {
                addLog('finish', 'Could not remove CRM record links: ' + e.getMessage(), e.getTypeName(), null, null);
            }
        }
        if (!logs.isEmpty()) {
            try {
                insert logs;
            } catch (Exception e) {
                System.debug('CRMCalloutQueueable: could not write Generic_Log__c: ' + e.getMessage());
            }
        }
        // Requests left over because of the callout limit continue in a new job.
        if (!remaining.isEmpty()) {
            if (allowChaining && Limits.getQueueableJobs() < Limits.getLimitQueueableJobs()) {
                System.enqueueJob(new CRMCalloutQueueable(remaining));
            } else {
                System.debug('CRMCalloutQueueable: ' + remaining.size() + ' request(s) not sent (job limit).');
            }
        }
    }

    private void addLog(String method, String message, String type, String detail,
                        IntegrationSyncService.CRMCalloutRequest request) {
        String context = request == null ? '' :
            'Provider: ' + request.provider + ' | Object: ' + request.crmObject + ' | Operation: ' + request.operation
            + (request.recordId == null ? '' : ' | Record: ' + request.recordId) + '\n';
        System.debug('CRMCalloutQueueable.' + method + ': ' + message);
        logs.add(new Generic_Log__c(
            Class_Name__c = 'CRMCalloutQueueable',
            Class_Method__c = method,
            Error_Message__c = message == null ? null : message.left(1000),
            Exception_Type__c = type,
            Additional_Error_Information__c = (context + (detail == null ? '' : detail)).left(32768),
            Severity__c = type == 'MappingWarning' ? 'Low' : 'High',
            User_Id__c = UserInfo.getUserId(),
            User_Name__c = UserInfo.getUserName()
        ));
    }

    private static String transformCrmObject(String crmObjectName) {
        String name = crmObjectName == null ? '' : crmObjectName.trim();
        switch on name {
            when 'Contact' { return 'contacts'; }
            when 'Company' { return 'companies'; }
            when 'Deal'    { return 'deals'; }
            when 'Account' { return 'accounts'; }
            when 'Lead'    { return 'leads'; }
            when 'Task'    { return 'tasks'; }
            when else      { return name.toLowerCase() + 's'; }
        }
    }
}
