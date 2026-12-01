/**
 * Class Name      : CrmInboundSyncService
 * Created On      : Nov 18, 2026
 * Description     : CRM -> Salesforce. Pulls leads created or changed in HubSpot (contacts), Monday.com
 *                   (the Leads board) and Zoho CRM (Leads) into Salesforce Leads.
 *
 *  - Runs for every connected CRM (Integration_Status__c.Is_Connected__c) that has Lead field mappings.
 *    The same Integration_Field_Mapping__c rows used to send leads out are read the other way round.
 *  - Only records changed since the last pull are read (Integration_Status__c.Last_Inbound_Sync__c;
 *    the first pull looks back 24 hours).
 *  - A CRM record is matched to a Salesforce Lead by its CRM_Sync_Link__c, then by Email, and is
 *    created otherwise. A matched Lead is only updated when a mapped value differs, and blank CRM
 *    values never clear Salesforce values.
 *  - Leads saved here are not sent back to the CRM they came from; they are still sent to the other
 *    connected CRMs (one CRMCalloutQueueable job at the end).
 *  - All callouts happen first, then all DML. Errors are written to Generic_Log__c.
 *
 * Nov 20, 2026 - deletes:
 *  - A record deleted in the CRM deletes its linked Salesforce Lead (to the Recycle Bin, so it can
 *    be restored), and the Lead is then removed from the other connected CRMs as well.
 *  - Zoho lists its deleted records; HubSpot and Monday do not, so every run checks whether up to
 *    500 linked records still exist (those checked longest ago first). If a CRM reports every
 *    checked record missing, nothing is deleted (more likely a CRM/API problem) and it is logged.
 *  - Monday email, phone and link columns use their real value, not the display text.
 *
 * Run it every 15 minutes with CrmInboundSyncScheduler.scheduleEvery15Minutes(), or once with
 * CrmInboundSyncScheduler.runNow().
 */
public with sharing class CrmInboundSyncService implements Queueable, Database.AllowsCallouts {

    private static final String HUBSPOT_BASE = 'https://api.hubapi.com';
    private static final String MONDAY_API = 'https://api.monday.com/v2';
    private static final String MONDAY_API_VERSION = '2024-10';
    private static final Set<String> SUPPORTED = new Set<String>{ 'hubspot', 'monday', 'zoho' };
    private static final Integer MAX_PAGES = 10;
    private static final Integer FIRST_RUN_LOOKBACK_HOURS = 24;
    /** Re-reads a little before the last pull so records saved during it are not missed. */
    private static final Integer OVERLAP_MINUTES = 2;
    private static final String FULL_NAME = 'full name';
    /** Company of a Lead created from a CRM record that has no company (Salesforce requires one). */
    @TestVisible private static final String COMPANY_NOT_PROVIDED = 'Not Provided';

    /** Tests run the job synchronously and must not start another one. */
    @TestVisible private static Boolean enqueueOutbound = !Test.isRunningTest();
    @TestVisible private static List<IntegrationSyncService.CRMCalloutRequest> lastOutbound
        = new List<IntegrationSyncService.CRMCalloutRequest>();
    @TestVisible private Integer createdCount = 0;
    @TestVisible private Integer updatedCount = 0;
    @TestVisible private Integer deletedCount = 0;
    /** Linked HubSpot / Monday records checked for deletion per run. */
    @TestVisible private static Integer deleteCheckLimit = 500;
    /** Below this many checked records, "all missing" is trusted (e.g. the one test record). */
    private static final Integer DELETE_SAFETY_MIN = 5;

    private final Datetime startedAt = System.now();
    private Map<String, String> tokens = new Map<String, String>();
    private Set<String> refreshedProviders = new Set<String>();
    private Map<String, CRM_Sync_Link__c> linksToSave = new Map<String, CRM_Sync_Link__c>();
    /** Links whose CRM record still exists (checked now, so others are checked first next time). */
    private Map<Id, CRM_Sync_Link__c> linksToTouch = new Map<Id, CRM_Sync_Link__c>();
    private Set<Id> linkIdsToDelete = new Set<Id>();
    private List<Generic_Log__c> logs = new List<Generic_Log__c>();

    /** One CRM object of one provider to pull, e.g. monday + Lead. */
    private class Pull {
        String provider;
        String crmObject;
        List<Integration_Field_Mapping__c> mappings = new List<Integration_Field_Mapping__c>();
        Datetime since;
        /** CRM record id -> (lower-case CRM field label -> value). */
        Map<String, Map<String, Object>> records = new Map<String, Map<String, Object>>();
        Boolean fetched = false;
        /** HubSpot / Monday: linked records to check (CRM record id -> link). */
        Map<String, CRM_Sync_Link__c> linksToCheck = new Map<String, CRM_Sync_Link__c>();
        /** CRM record ids deleted in the CRM. */
        Set<String> deletedIds = new Set<String>();
        Boolean deletesFetched = false;
    }

    public void execute(QueueableContext context) {
        run();
    }

    @TestVisible
    private void run() {
        Map<String, Integration_Status__c> statuses = connectedStatuses();
        List<Pull> pulls = plan(statuses);

        // 1. Callouts
        for (Pull p : pulls) {
            try {
                fetch(p);
                p.fetched = true;
            } catch (Exception e) {
                addLog('fetch', p, e.getMessage(), e.getTypeName(), e.getStackTraceString());
            }
            try {
                fetchDeleted(p);
                p.deletesFetched = true;
            } catch (Exception e) {
                addLog('fetchDeleted', p, e.getMessage(), e.getTypeName(), e.getStackTraceString());
            }
        }

        // 2. DML
        List<IntegrationSyncService.CRMCalloutRequest> outbound = new List<IntegrationSyncService.CRMCalloutRequest>();
        Set<String> pulledProviders = new Set<String>();
        for (Pull p : pulls) {
            if (!p.fetched) continue;
            try {
                outbound.addAll(save(p));
                pulledProviders.add(p.provider);
            } catch (Exception e) {
                addLog('save', p, e.getMessage(), e.getTypeName(), e.getStackTraceString());
            }
        }
        // Deletes after updates, so a record changed and then deleted ends up deleted.
        for (Pull p : pulls) {
            if (!p.deletesFetched) continue;
            try {
                outbound.addAll(saveDeletes(p));
            } catch (Exception e) {
                addLog('saveDeletes', p, e.getMessage(), e.getTypeName(), e.getStackTraceString());
            }
        }
        finish(statuses, pulledProviders, outbound);
    }

    // ================= PLAN =================

    private static Map<String, Integration_Status__c> connectedStatuses() {
        Map<String, Integration_Status__c> result = new Map<String, Integration_Status__c>();
        for (Integration_Status__c status : [
            SELECT Id, Name, Last_Inbound_Sync__c FROM Integration_Status__c WHERE Is_Connected__c = true
        ]) {
            if (String.isNotBlank(status.Name)) result.put(status.Name.trim().toLowerCase(), status);
        }
        return result;
    }

    private List<Pull> plan(Map<String, Integration_Status__c> statuses) {
        Map<String, Pull> byKey = new Map<String, Pull>();
        for (Integration_Field_Mapping__c m : [
            SELECT Provider__c, CRM_Object__c, Salesforce_Field__c, CRM_Field__c
            FROM Integration_Field_Mapping__c
            WHERE Salesforce_Object__c = 'Lead'
            ORDER BY CreatedDate
        ]) {
            if (String.isBlank(m.Provider__c) || String.isBlank(m.CRM_Object__c)
                || String.isBlank(m.Salesforce_Field__c) || String.isBlank(m.CRM_Field__c)) continue;
            String provider = m.Provider__c.trim().toLowerCase();
            if (!SUPPORTED.contains(provider) || !statuses.containsKey(provider)) continue;

            String key = provider + '|' + m.CRM_Object__c;
            Pull p = byKey.get(key);
            if (p == null) {
                p = new Pull();
                p.provider = provider;
                p.crmObject = m.CRM_Object__c;
                Datetime last = statuses.get(provider).Last_Inbound_Sync__c;
                p.since = last == null
                    ? startedAt.addHours(-FIRST_RUN_LOOKBACK_HOURS)
                    : last.addMinutes(-OVERLAP_MINUTES);
                byKey.put(key, p);
            }
            p.mappings.add(m);
        }
        // HubSpot and Monday cannot list deleted records: check whether linked ones still exist.
        for (Pull p : byKey.values()) {
            if (p.provider != 'hubspot' && p.provider != 'monday') continue;
            String provider = p.provider;
            String crmObject = p.crmObject;
            Integer checkLimit = deleteCheckLimit;
            for (CRM_Sync_Link__c link : [
                SELECT Id, CRM_Record_Id__c FROM CRM_Sync_Link__c
                WHERE Provider__c = :provider AND Salesforce_Object__c = 'Lead' AND CRM_Object__c = :crmObject
                    AND CRM_Record_Id__c != null
                WITH SYSTEM_MODE
                ORDER BY Last_Synced_At__c ASC NULLS FIRST
                LIMIT :checkLimit
            ]) {
                p.linksToCheck.put(link.CRM_Record_Id__c, link);
            }
        }
        return byKey.values();
    }

    private void fetch(Pull p) {
        if (p.provider == 'hubspot') {
            fetchHubSpot(p);
        } else if (p.provider == 'monday') {
            fetchMonday(p);
        } else {
            fetchZoho(p);
        }
    }

    // ================= HUBSPOT =================

    private void fetchHubSpot(Pull p) {
        String objectType = CRMCalloutQueueable.hubSpotObjectType(p.crmObject);

        // Mapped labels -> HubSpot internal property names
        HttpResponse propsRes = send('hubspot', HUBSPOT_BASE + '/crm/v3/properties/' + objectType, 'GET', null, 'Bearer', null);
        ensureOk(propsRes, 'HubSpot ' + objectType + ' properties');
        Map<String, String> nameByKey = new Map<String, String>();
        for (Object item : listOf(parse(propsRes).get('results'))) {
            Map<String, Object> prop = (Map<String, Object>) item;
            String name = (String) prop.get('name');
            String label = (String) prop.get('label');
            if (String.isBlank(name)) continue; 
            nameByKey.put(name.toLowerCase(), name);
            if (String.isNotBlank(label) && !nameByKey.containsKey(label.toLowerCase())) nameByKey.put(label.toLowerCase(), name);
        }
        Map<String, String> propertyByCrmKey = new Map<String, String>();
        for (Integration_Field_Mapping__c m : p.mappings) {
            String name = nameByKey.get(m.CRM_Field__c.trim().toLowerCase());
            if (name != null) propertyByCrmKey.put(m.CRM_Field__c.trim().toLowerCase(), name);
        }
        if (propertyByCrmKey.isEmpty()) throw new CalloutException('None of the mapped HubSpot fields exist in ' + objectType + '.');
        Set<String> properties = new Set<String>(propertyByCrmKey.values());
        properties.add('lastmodifieddate');

        String after = null;
        for (Integer page = 0; page < MAX_PAGES; page++) {
            Map<String, Object> body = new Map<String, Object>{
                'filterGroups' => new List<Object>{ new Map<String, Object>{ 'filters' => new List<Object>{
                    new Map<String, Object>{
                        'propertyName' => 'lastmodifieddate',
                        'operator' => 'GT',
                        'value' => String.valueOf(p.since.getTime())
                    } } } },
                'sorts' => new List<Object>{ new Map<String, Object>{ 'propertyName' => 'lastmodifieddate', 'direction' => 'ASCENDING' } },
                'properties' => new List<String>(properties),
                'limit' => 100
            };
            if (after != null) body.put('after', after);
            HttpResponse res = send('hubspot', HUBSPOT_BASE + '/crm/v3/objects/' + objectType + '/search', 'POST',
                JSON.serialize(body), 'Bearer', null);
            ensureOk(res, 'HubSpot ' + objectType + ' search');
            Map<String, Object> parsed = parse(res);

            for (Object item : listOf(parsed.get('results'))) {
                Map<String, Object> row = (Map<String, Object>) item;
                Map<String, Object> props = row.get('properties') instanceof Map<String, Object>
                    ? (Map<String, Object>) row.get('properties') : new Map<String, Object>();
                Map<String, Object> values = new Map<String, Object>();
                for (String crmKey : propertyByCrmKey.keySet()) values.put(crmKey, props.get(propertyByCrmKey.get(crmKey)));
                p.records.put(String.valueOf(row.get('id')), values);
            }
             
            after = null;
            if (parsed.get('paging') instanceof Map<String, Object>) {
                Object next = ((Map<String, Object>) parsed.get('paging')).get('next');
                if (next instanceof Map<String, Object>) {
                    Object a = ((Map<String, Object>) next).get('after');
                    after = a == null ? null : String.valueOf(a);
                }
            }
            if (after == null) break;
        }
    }

    // ================= ZOHO =================

    private void fetchZoho(Pull p) {
        String module = CRMCalloutQueueable.zohoModule(p.crmObject);
        String base = CRMCalloutQueueable.zohoBase();

        HttpResponse fieldsRes = send('zoho', base + '/crm/v2/settings/fields?module=' + EncodingUtil.urlEncode(module, 'UTF-8'),
            'GET', null, 'Zoho-oauthtoken', null);
        ensureOk(fieldsRes, 'Zoho ' + module + ' fields');
        Map<String, String> apiByKey = new Map<String, String>();
        for (Object item : listOf(parse(fieldsRes).get('fields'))) {
            Map<String, Object> f = (Map<String, Object>) item;
            String apiName = (String) f.get('api_name');
            String label = (String) f.get('field_label');
            if (String.isBlank(apiName)) continue;
            apiByKey.put(apiName.toLowerCase(), apiName);
            if (String.isNotBlank(label) && !apiByKey.containsKey(label.toLowerCase())) apiByKey.put(label.toLowerCase(), apiName);
        }
        Map<String, String> apiByCrmKey = new Map<String, String>();
        for (Integration_Field_Mapping__c m : p.mappings) {
            String apiName = apiByKey.get(m.CRM_Field__c.trim().toLowerCase());
            if (apiName != null) apiByCrmKey.put(m.CRM_Field__c.trim().toLowerCase(), apiName);
        }
        if (apiByCrmKey.isEmpty()) throw new CalloutException('None of the mapped Zoho fields exist in ' + module + '.');

        Map<String, String> headers = new Map<String, String>{
            'If-Modified-Since' => p.since.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss') + '+00:00'
        };
        String fields = EncodingUtil.urlEncode(String.join(new List<String>(new Set<String>(apiByCrmKey.values())), ','), 'UTF-8');
        for (Integer page = 1; page <= MAX_PAGES; page++) {
            HttpResponse res = send('zoho', base + '/crm/v2/' + module + '?fields=' + fields + '&per_page=200&page=' + page
                + '&sort_by=Modified_Time&sort_order=asc', 'GET', null, 'Zoho-oauthtoken', headers);
            // 304 / 204: nothing changed since the last pull
            if (res.getStatusCode() == 304 || res.getStatusCode() == 204) break;
            ensureOk(res, 'Zoho ' + module);
            Map<String, Object> parsed = parse(res);
            for (Object item : listOf(parsed.get('data'))) {
                Map<String, Object> row = (Map<String, Object>) item;
                Map<String, Object> values = new Map<String, Object>();
                for (String crmKey : apiByCrmKey.keySet()) values.put(crmKey, row.get(apiByCrmKey.get(crmKey)));
                p.records.put(String.valueOf(row.get('id')), values);
            }
            Object info = parsed.get('info');
            if (!(info instanceof Map<String, Object>) || ((Map<String, Object>) info).get('more_records') != true) break;
        }
    }

    // ================= MONDAY.COM =================

    private static final String MONDAY_ITEM_FIELDS = 'cursor items { id name updated_at column_values { type text value column { title } } }';

    private void fetchMonday(Pull p) {
        String boardId = CrmMetadataSyncService.getMondayBoardId(p.crmObject, token('monday'));
        if (String.isBlank(boardId)) throw new CalloutException('No Monday board found for ' + p.crmObject + '.');

        // Newest changes first, so reading can stop at the first item older than the last pull.
        // If Monday does not accept the ordering, the newest pages are read unordered instead.
        Boolean ordered = true;
        String nextCursor = null;
        for (Integer page = 0; page < MAX_PAGES; page++) {
            Map<String, Object> data;
            Map<String, Object> itemsPage;
            if (nextCursor == null) {
                String query = 'query ($ids: [ID!]) { boards (ids: $ids) { items_page (limit: 100'
                    + (ordered ? ', query_params: {order_by: [{column_id: "__last_updated__", direction: desc}]}' : '')
                    + ') { ' + MONDAY_ITEM_FIELDS + ' } } }';
                data = mondayQuery(query, new Map<String, Object>{ 'ids' => new List<String>{ boardId } });
                if (data == null && ordered) {
                    ordered = false;
                    page--;
                    continue;
                }
                if (data == null) throw new CalloutException('Monday did not return the items of board ' + boardId + '.');
                List<Object> boards = listOf(data.get('boards'));
                itemsPage = boards.isEmpty() ? null : (Map<String, Object>) ((Map<String, Object>) boards[0]).get('items_page');
            } else {
                data = mondayQuery('query ($c: String!) { next_items_page (limit: 100, cursor: $c) { ' + MONDAY_ITEM_FIELDS + ' } }',
                    new Map<String, Object>{ 'c' => nextCursor });
                if (data == null) throw new CalloutException('Monday did not return the next page of board ' + boardId + '.');
                itemsPage = (Map<String, Object>) data.get('next_items_page');
            }
            if (itemsPage == null) break;

            Boolean reachedOld = false;
            for (Object item : listOf(itemsPage.get('items'))) {
                Map<String, Object> row = (Map<String, Object>) item;
                Datetime updated = mondayTime((String) row.get('updated_at'));
                if (updated != null && updated <= p.since) {
                    if (ordered) {
                        reachedOld = true;
                        break;
                    }
                    continue;
                }
                Map<String, Object> byTitle = new Map<String, Object>{ 'name' => row.get('name') };
                for (Object c : listOf(row.get('column_values'))) {
                    Map<String, Object> col = (Map<String, Object>) c;
                    Object column = col.get('column');
                    String title = column instanceof Map<String, Object> ? (String) ((Map<String, Object>) column).get('title') : null;
                    if (String.isNotBlank(title) && !byTitle.containsKey(title.toLowerCase())) byTitle.put(title.toLowerCase(), mondayColumnValue(col));
                }
                Map<String, Object> values = new Map<String, Object>();
                for (Integration_Field_Mapping__c m : p.mappings) {
                    String crmKey = m.CRM_Field__c.trim().toLowerCase();
                    values.put(crmKey, byTitle.get(crmKey));
                }
                p.records.put(String.valueOf(row.get('id')), values);
            }
            nextCursor = (String) itemsPage.get('cursor');
            if (reachedOld || String.isBlank(nextCursor)) break;
        }
    }

    /** "data" of a Monday GraphQL answer, or null when Monday reported an error (it answers errors with 200 too). */
    private Map<String, Object> mondayQuery(String query, Map<String, Object> variables) {
        HttpResponse res = send('monday', MONDAY_API, 'POST',
            JSON.serialize(new Map<String, Object>{ 'query' => query, 'variables' => variables }), null, null);
        Map<String, Object> parsed;
        try {
            parsed = parse(res);
        } catch (Exception e) {
            return null;
        }
        if (res.getStatusCode() >= 300 || parsed.containsKey('errors') || parsed.containsKey('error_message')) return null;
        return parsed.get('data') instanceof Map<String, Object> ? (Map<String, Object>) parsed.get('data') : null;
    }

    /**
     * A Monday column's plain value. Email, phone and link columns show "address - label" as text,
     * so their real address / number / URL is read from the column's JSON value instead.
     */
    @TestVisible
    private static Object mondayColumnValue(Map<String, Object> col) {
        String type = col.get('type') == null ? '' : String.valueOf(col.get('type')).toLowerCase();
        Object raw = col.get('value');
        if (raw != null && (type == 'email' || type == 'phone' || type == 'link')) {
            try {
                Map<String, Object> parsed = (Map<String, Object>) JSON.deserializeUntyped(String.valueOf(raw));
                Object plain = parsed.get(type == 'email' ? 'email' : type == 'phone' ? 'phone' : 'url');
                if (plain != null && String.isNotBlank(String.valueOf(plain))) return plain;
            } catch (Exception e) {
                System.debug('CrmInboundSyncService: unreadable Monday ' + type + ' value; using its text.');
            }
        }
        return col.get('text');
    }

    // ================= DELETED IN THE CRM =================

    private void fetchDeleted(Pull p) {
        if (p.provider == 'zoho') {
            // Zoho lists records deleted since a time (recycle bin and permanently deleted).
            String module = CRMCalloutQueueable.zohoModule(p.crmObject);
            Map<String, String> headers = new Map<String, String>{
                'If-Modified-Since' => p.since.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss') + '+00:00'
            };
            for (Integer page = 1; page <= MAX_PAGES; page++) {
                HttpResponse res = send('zoho', CRMCalloutQueueable.zohoBase() + '/crm/v2/' + module
                    + '/deleted?type=all&per_page=200&page=' + page, 'GET', null, 'Zoho-oauthtoken', headers);
                if (res.getStatusCode() == 304 || res.getStatusCode() == 204) break;
                ensureOk(res, 'Zoho deleted ' + module);
                Map<String, Object> parsed = parse(res);
                for (Object item : listOf(parsed.get('data'))) {
                    Object id = ((Map<String, Object>) item).get('id');
                    if (id != null) p.deletedIds.add(String.valueOf(id));
                }
                Object info = parsed.get('info');
                if (!(info instanceof Map<String, Object>) || ((Map<String, Object>) info).get('more_records') != true) break;
            }
            return;
        }
        if (p.linksToCheck.isEmpty()) return;

        List<String> ids = new List<String>(p.linksToCheck.keySet());
        Set<String> found = new Set<String>();
        for (Integer start = 0; start < ids.size(); start += 100) {
            List<String> chunk = new List<String>();
            for (Integer i = start; i < Math.min(ids.size(), start + 100); i++) chunk.add(ids[i]);
            found.addAll(p.provider == 'hubspot' ? hubSpotExisting(p, chunk) : mondayExisting(chunk));
        }
        Set<String> missing = new Set<String>(ids);
        missing.removeAll(found);
        // Every checked record gone at once is more likely a CRM or API problem than real deletes.
        if (ids.size() >= DELETE_SAFETY_MIN && missing.size() == ids.size()) {
            throw new CalloutException(providerLabel(p.provider) + ' reported all ' + ids.size()
                + ' checked records as missing, so no Lead was deleted (safety check). Check the CRM connection.');
        }
        p.deletedIds.addAll(missing);
    }

    /** Ids among these that still exist in HubSpot. */
    private Set<String> hubSpotExisting(Pull p, List<String> ids) {
        List<Object> inputs = new List<Object>();
        for (String id : ids) inputs.add(new Map<String, Object>{ 'id' => id });
        HttpResponse res = send('hubspot', HUBSPOT_BASE + '/crm/v3/objects/' + CRMCalloutQueueable.hubSpotObjectType(p.crmObject)
            + '/batch/read', 'POST', JSON.serialize(new Map<String, Object>{
                'inputs' => inputs, 'properties' => new List<String>{ 'email' } }), 'Bearer', null);
        Set<String> found = new Set<String>();
        String body = res.getBody() == null ? '' : res.getBody();
        // HubSpot may answer 404 when none of the ids exist.
        if (res.getStatusCode() == 404 && body.contains('OBJECT_NOT_FOUND')) return found;
        ensureOk(res, 'HubSpot batch read');
        for (Object item : listOf(parse(res).get('results'))) {
            Object id = ((Map<String, Object>) item).get('id');
            if (id != null) found.add(String.valueOf(id));
        }
        return found;
    }

    /** Ids among these that still exist on Monday (archived items count as existing). */
    private Set<String> mondayExisting(List<String> ids) {
        Map<String, Object> data = mondayQuery('query ($ids: [ID!]) { items (ids: $ids, limit: 100) { id state } }',
            new Map<String, Object>{ 'ids' => ids });
        if (data == null) throw new CalloutException('Monday did not say which items still exist.');
        Set<String> found = new Set<String>();
        for (Object item : listOf(data.get('items'))) {
            Map<String, Object> row = (Map<String, Object>) item;
            String state = row.get('state') == null ? '' : String.valueOf(row.get('state')).toLowerCase();
            if (state != 'deleted' && row.get('id') != null) found.add(String.valueOf(row.get('id')));
        }
        return found;
    }

    /** Deletes the Leads linked to records deleted in the CRM; returns the deletes for the other CRMs. */
    private List<IntegrationSyncService.CRMCalloutRequest> saveDeletes(Pull p) {
        for (String crmId : p.linksToCheck.keySet()) {
            if (p.deletedIds.contains(crmId)) continue;
            Id linkId = p.linksToCheck.get(crmId).Id;
            linksToTouch.put(linkId, new CRM_Sync_Link__c(Id = linkId, Last_Synced_At__c = System.now()));
        }
        if (p.deletedIds.isEmpty()) return new List<IntegrationSyncService.CRMCalloutRequest>();

        Set<String> deleted = p.deletedIds;
        String provider = p.provider;
        Set<Id> leadIds = new Set<Id>();
        for (CRM_Sync_Link__c link : [
            SELECT Id, Link_Key__c, Salesforce_Record_Id__c FROM CRM_Sync_Link__c
            WHERE Provider__c = :provider AND Salesforce_Object__c = 'Lead' AND CRM_Record_Id__c IN :deleted
            WITH SYSTEM_MODE
        ]) {
            linkIdsToDelete.add(link.Id);
            linksToTouch.remove(link.Id);
            linksToSave.remove(link.Link_Key__c);
            try {
                leadIds.add(Id.valueOf(link.Salesforce_Record_Id__c));
            } catch (Exception e) {
                continue; // not a record id
            }
        }
        if (leadIds.isEmpty()) return new List<IntegrationSyncService.CRMCalloutRequest>();

        List<Lead> leads = [SELECT Id FROM Lead WHERE Id IN :leadIds AND IsConverted = false];
        String label = providerLabel(p.provider);
        IntegrationSyncService.startCollecting(new Set<String>{ p.provider });
        List<IntegrationSyncService.CRMCalloutRequest> outbound;
        try {
            List<Database.DeleteResult> results = Database.delete(leads, false);
            for (Integer i = 0; i < results.size(); i++) {
                if (results[i].isSuccess()) {
                    deletedCount++;
                } else {
                    addLog('saveDeletes', p, 'Could not delete Lead ' + leads[i].Id + ' (deleted in ' + label + '): '
                        + errorText(results[i].getErrors()), 'DmlError', null);
                }
            }
        } finally {
            outbound = IntegrationSyncService.stopCollecting();
        }
        return outbound;
    }

    @TestVisible
    private static Datetime mondayTime(String value) {
        if (String.isBlank(value)) return null;
        try {
            return Datetime.valueOfGmt(value.replace('T', ' ').left(19));
        } catch (Exception e) {
            return null;
        }
    }

    // ================= SAVE TO SALESFORCE =================

    private List<IntegrationSyncService.CRMCalloutRequest> save(Pull p) {
        if (p.records.isEmpty()) return new List<IntegrationSyncService.CRMCalloutRequest>();

        Map<String, SObjectField> leadFields = Schema.SObjectType.Lead.fields.getMap();
        Map<String, String> apiByLabel = new Map<String, String>();
        for (String apiName : leadFields.keySet()) {
            String label = leadFields.get(apiName).getDescribe().getLabel();
            if (!apiByLabel.containsKey(label)) apiByLabel.put(label, apiName);
        }

        // CRM field key -> Lead field API name ('full name' fills First and Last Name)
        Map<String, String> sfFieldByCrmKey = new Map<String, String>();
        for (Integration_Field_Mapping__c m : p.mappings) {
            String crmKey = m.CRM_Field__c.trim().toLowerCase();
            String sfField = m.Salesforce_Field__c.trim();
            if (sfField.equalsIgnoreCase('Full Name')) {
                sfFieldByCrmKey.put(crmKey, FULL_NAME);
            } else if (leadFields.containsKey(sfField.toLowerCase())) {
                sfFieldByCrmKey.put(crmKey, leadFields.get(sfField.toLowerCase()).getDescribe().getName());
            } else if (apiByLabel.containsKey(sfField)) {
                sfFieldByCrmKey.put(crmKey, leadFields.get(apiByLabel.get(sfField)).getDescribe().getName());
            }
        }

        // The CRM values as Lead field values
        Map<String, Map<String, Object>> leadValuesByCrmId = new Map<String, Map<String, Object>>();
        Set<String> emails = new Set<String>();
        for (String crmId : p.records.keySet()) {
            Map<String, Object> values = new Map<String, Object>();
            Map<String, Object> crmValues = p.records.get(crmId);
            for (String crmKey : sfFieldByCrmKey.keySet()) {
                String sfField = sfFieldByCrmKey.get(crmKey);
                Object raw = crmValues.get(crmKey);
                if (sfField == FULL_NAME) {
                    String full = text(raw);
                    if (String.isBlank(full)) continue;
                    Integer space = full.trim().lastIndexOf(' ');
                    if (space > 0) {
                        values.put('FirstName', full.trim().left(space).trim().left(40));
                        values.put('LastName', full.trim().substring(space + 1).left(80));
                    } else {
                        values.put('LastName', full.trim().left(80));
                    }
                    continue;
                }
                Object value = toSalesforce(leadFields.get(sfField.toLowerCase()).getDescribe(), raw);
                if (value != null) values.put(sfField, value);
            }
            if (values.isEmpty()) continue;
            leadValuesByCrmId.put(crmId, values);
            if (values.get('Email') != null) emails.add(String.valueOf(values.get('Email')).toLowerCase());
        }
        if (leadValuesByCrmId.isEmpty()) return new List<IntegrationSyncService.CRMCalloutRequest>();

        // Existing Leads: by link first, then by email
        Map<String, Id> leadIdByCrmId = new Map<String, Id>();
        Set<String> crmIds = leadValuesByCrmId.keySet();
        for (CRM_Sync_Link__c link : [
            SELECT CRM_Record_Id__c, Salesforce_Record_Id__c FROM CRM_Sync_Link__c
            WHERE Provider__c = :p.provider AND Salesforce_Object__c = 'Lead' AND CRM_Record_Id__c IN :crmIds
            WITH SYSTEM_MODE
        ]) {
            try {
                leadIdByCrmId.put(link.CRM_Record_Id__c, Id.valueOf(link.Salesforce_Record_Id__c));
            } catch (Exception e) {
                continue; // not a record id
            }
        }

        Set<String> fieldNames = new Set<String>{ 'Id', 'Email' };
        for (Map<String, Object> values : leadValuesByCrmId.values()) fieldNames.addAll(values.keySet());
        Set<Id> linkedIds = new Set<Id>(leadIdByCrmId.values());
        Map<Id, Lead> existing = new Map<Id, Lead>();
        Map<String, Lead> byEmail = new Map<String, Lead>();
        String fieldList = String.join(new List<String>(fieldNames), ', ');
        for (Lead l : (List<Lead>) Database.query('SELECT ' + fieldList + ' FROM Lead WHERE IsConverted = false AND '
            + '(Id IN :linkedIds OR Email IN :emails) ORDER BY CreatedDate')) {
            existing.put(l.Id, l);
            if (l.Email != null && !byEmail.containsKey(l.Email.toLowerCase())) byEmail.put(l.Email.toLowerCase(), l);
        }

        List<Lead> inserts = new List<Lead>();  
        List<String> insertCrmIds = new List<String>();
        List<Lead> updates = new List<Lead>();
        List<String> updateCrmIds = new List<String>();
        Set<Id> updating = new Set<Id>();
        Set<String> newEmails = new Set<String>();
        String providerLabel = providerLabel(p.provider);

        for (String crmId : leadValuesByCrmId.keySet()) {
            Map<String, Object> values = leadValuesByCrmId.get(crmId);
            String email = values.get('Email') == null ? null : String.valueOf(values.get('Email')).toLowerCase();
            Lead match = existing.get(leadIdByCrmId.get(crmId));
            if (match == null && email != null) match = byEmail.get(email);

            if (match != null) {
                rememberLink(p, match.Id, crmId);
                if (updating.contains(match.Id)) continue;
                Lead upd = new Lead(Id = match.Id);
                Boolean changed = false;
                for (String field : values.keySet()) {
                    if (!leadFields.get(field.toLowerCase()).getDescribe().isUpdateable()) continue;
                    if (sameValue(match.get(field), values.get(field))) continue;
                    upd.put(field, values.get(field));
                    changed = true;
                }
                if (changed) {
                    updates.add(upd);
                    updateCrmIds.add(crmId);
                    updating.add(match.Id);
                }
                continue;
            }

            // The same new person twice in one pull: create once.
            if (email != null && !newEmails.add(email)) continue;
            Lead created = new Lead();
            for (String field : values.keySet()) {
                if (leadFields.get(field.toLowerCase()).getDescribe().isCreateable()) created.put(field, values.get(field));
            }
            // Salesforce requires a Last Name and a Company.
            if (String.isBlank(created.LastName)) created.LastName = String.isNotBlank(created.FirstName) ? created.FirstName : 'Unknown';
            if (created.LastName == created.FirstName) created.FirstName = null;
            if (String.isBlank(created.Company)) created.Company = COMPANY_NOT_PROVIDED;
            inserts.add(created);
            insertCrmIds.add(crmId);
        }

        // Save without sending these Leads back to the CRM they came from.
        IntegrationSyncService.startCollecting(new Set<String>{ p.provider });
        List<IntegrationSyncService.CRMCalloutRequest> outbound;
        try {
            if (!inserts.isEmpty()) {
                List<Database.SaveResult> results = Database.insert(inserts, false);
                for (Integer i = 0; i < results.size(); i++) {
                    if (results[i].isSuccess()) {
                        createdCount++;
                        rememberLink(p, results[i].getId(), insertCrmIds[i]);
                    } else {
                        addLog('save', p, 'Could not create a Lead from ' + providerLabel + ' record ' + insertCrmIds[i]
                            + ': ' + errorText(results[i].getErrors()), 'DmlError', null);
                    }
                }
            }
            if (!updates.isEmpty()) {
                List<Database.SaveResult> results = Database.update(updates, false);
                for (Integer i = 0; i < results.size(); i++) {
                    if (results[i].isSuccess()) {
                        updatedCount++;
                    } else {
                        addLog('save', p, 'Could not update Lead ' + updates[i].Id + ' from ' + providerLabel + ' record '
                            + updateCrmIds[i] + ': ' + errorText(results[i].getErrors()), 'DmlError', null);
                    }
                }
            }
        } finally {
            outbound = IntegrationSyncService.stopCollecting();
        }
        return outbound;
    }

    /** A CRM value as the Lead field's type; null when it cannot be stored there. */
    @TestVisible
    private static Object toSalesforce(Schema.DescribeFieldResult field, Object raw) {
        String s = text(raw);
        if (String.isBlank(s)) return null;
        try {
            switch on field.getType() {
                when BOOLEAN {
                    return s.equalsIgnoreCase('true') || s == '1' || s.equalsIgnoreCase('yes') || s.equalsIgnoreCase('v');
                }
                when INTEGER {
                    return Integer.valueOf(s.split('\\.')[0].replaceAll('[^0-9\\-]', ''));
                }
                when DOUBLE, CURRENCY, PERCENT {
                    return Decimal.valueOf(s.replaceAll('[^0-9.\\-]', ''));
                }
                when DATE {
                    return Date.valueOf(s.left(10));
                }
                when DATETIME {
                    if (s.isNumeric()) return Datetime.newInstance(Long.valueOf(s));
                    return (Datetime) JSON.deserialize('"' + s + '"', Datetime.class);
                }
                when MULTIPICKLIST {
                    return s.replace(', ', ';').replace(',', ';');
                }
                when STRING, TEXTAREA, EMAIL, PHONE, URL, PICKLIST, COMBOBOX {
                    Integer length = field.getLength();
                    return length > 0 && s.length() > length ? s.left(length) : s;
                }
                when else {
                    return null; // lookups, ids, addresses...
                }
            }
        } catch (Exception e) {
            return null;
        }
    }

    /** CRM values can be text, numbers, lists (multi-selects) or objects (Zoho lookups with a name). */
    private static String text(Object raw) {
        if (raw == null) return null;
        if (raw instanceof Map<String, Object>) {
            Map<String, Object> m = (Map<String, Object>) raw;
            Object name = m.containsKey('name') ? m.get('name') : m.get('display_value');
            return name == null ? null : String.valueOf(name).trim();
        }
        if (raw instanceof List<Object>) {
            List<String> parts = new List<String>();
            for (Object item : (List<Object>) raw) {
                String part = text(item);
                if (String.isNotBlank(part)) parts.add(part);
            }
            return parts.isEmpty() ? null : String.join(parts, ';');
        }
        return String.valueOf(raw).trim();
    }

    private static Boolean sameValue(Object a, Object b) {
        if (a == null || b == null) return a == null && b == null;
        if (a instanceof Decimal && b instanceof Decimal) return ((Decimal) a) == ((Decimal) b);
        return String.valueOf(a).equals(String.valueOf(b));
    }

    private void rememberLink(Pull p, Id leadId, String crmId) {
        String key = (p.provider + '|' + p.crmObject + '|' + leadId).left(255);
        linksToSave.put(key, new CRM_Sync_Link__c(
            Link_Key__c = key,
            Provider__c = p.provider,
            Salesforce_Object__c = 'Lead',
            Salesforce_Record_Id__c = leadId,
            CRM_Object__c = p.crmObject,
            CRM_Record_Id__c = crmId,
            Last_Synced_At__c = System.now()
        ));
    }

    // ================= FINISH =================

    private void finish(Map<String, Integration_Status__c> statuses, Set<String> pulledProviders,
                        List<IntegrationSyncService.CRMCalloutRequest> outbound) {
        for (String provider : refreshedProviders) {
            try {
                if (String.isNotBlank(tokens.get(provider))) OAuthTokenService.saveAccessToken(provider, tokens.get(provider));
            } catch (Exception e) {
                addLog('finish', null, 'Could not save the refreshed ' + provider + ' token: ' + e.getMessage(), e.getTypeName(), null);
            }
        }
        if (!linksToSave.isEmpty()) {
            try {
                Database.upsert(linksToSave.values(), CRM_Sync_Link__c.Link_Key__c, true, AccessLevel.SYSTEM_MODE);
            } catch (Exception e) {
                addLog('finish', null, 'Could not save CRM record links: ' + e.getMessage(), e.getTypeName(), null);
            }
        }
        if (!linksToTouch.isEmpty()) {
            try {
                Database.update(linksToTouch.values(), true, AccessLevel.SYSTEM_MODE);
            } catch (Exception e) {
                addLog('finish', null, 'Could not update CRM record links: ' + e.getMessage(), e.getTypeName(), null);
            }
        }
        if (!linkIdsToDelete.isEmpty()) {
            try {
                Database.delete(new List<Id>(linkIdsToDelete), true, AccessLevel.SYSTEM_MODE);
            } catch (Exception e) {
                addLog('finish', null, 'Could not remove CRM record links: ' + e.getMessage(), e.getTypeName(), null);
            }
        }
        // The next pull starts from this one (only for CRMs that were read without errors).
        List<Integration_Status__c> done = new List<Integration_Status__c>();
        for (String provider : pulledProviders) {
            done.add(new Integration_Status__c(Id = statuses.get(provider).Id, Last_Inbound_Sync__c = startedAt));
        }
        if (!done.isEmpty()) {
            try {
                update done;
            } catch (Exception e) {
                addLog('finish', null, 'Could not save the last pull time: ' + e.getMessage(), e.getTypeName(), null);
            }
        }
        if (!logs.isEmpty()) {
            try {
                insert logs;
            } catch (Exception e) {
                System.debug('CrmInboundSyncService: could not write Generic_Log__c: ' + e.getMessage());
            }
        }
        // New or changed Leads go on to the other connected CRMs.
        lastOutbound = outbound;
        if (!outbound.isEmpty() && enqueueOutbound && Limits.getQueueableJobs() < Limits.getLimitQueueableJobs()) {
            System.enqueueJob(new CRMCalloutQueueable(outbound));
        }
        System.debug('CrmInboundSyncService: ' + createdCount + ' Lead(s) created, ' + updatedCount + ' updated, '
            + deletedCount + ' deleted.');
    }

    // ================= HTTP + TOKENS =================

    private HttpResponse send(String provider, String endpoint, String method, String body, String authPrefix,
                              Map<String, String> headers) {
        HttpResponse res = sendOnce(provider, endpoint, method, body, authHeader(authPrefix, token(provider)), headers);
        if (res.getStatusCode() == 401 && !refreshedProviders.contains(provider)) {
            OAuthTokenService.TokenResponse refreshed = OAuthTokenService.refreshAccessToken(provider);
            tokens.put(provider, refreshed.accessToken);
            refreshedProviders.add(provider);
            res = sendOnce(provider, endpoint, method, body, authHeader(authPrefix, refreshed.accessToken), headers);
        }
        return res;
    }

    private static HttpResponse sendOnce(String provider, String endpoint, String method, String body, String auth,
                                         Map<String, String> headers) {
        HttpRequest req = new HttpRequest();
        req.setEndpoint(endpoint);
        req.setMethod(method);
        req.setTimeout(30000);
        req.setHeader('Authorization', auth);
        req.setHeader('Accept', 'application/json');
        if (provider == 'monday') req.setHeader('API-Version', MONDAY_API_VERSION);
        if (headers != null) {
            for (String name : headers.keySet()) req.setHeader(name, headers.get(name));
        }
        if (body != null) {
            req.setHeader('Content-Type', 'application/json');
            req.setBody(body);
        }
        return new Http().send(req);
    }

    private static String authHeader(String prefix, String token) {
        return String.isBlank(prefix) ? token : prefix + ' ' + token;
    }

    private String token(String provider) {
        if (!tokens.containsKey(provider)) {
            String value;
            try {
                value = OAuthTokenService.getValidAccessToken(provider);
            } catch (Exception e) {
                OAuthTokenService.TokenResponse refreshed = OAuthTokenService.refreshAccessToken(provider);
                value = refreshed.accessToken;
                refreshedProviders.add(provider);
            }
            tokens.put(provider, value);
        }
        return tokens.get(provider);
    }

    private static void ensureOk(HttpResponse res, String what) {
        if (res.getStatusCode() >= 300) {
            String body = res.getBody() == null ? '' : res.getBody();
            throw new CalloutException(what + ' returned ' + res.getStatusCode() + ': ' + body.left(2000));
        }
    }

    private static Map<String, Object> parse(HttpResponse res) {
        String body = res.getBody();
        if (String.isBlank(body)) return new Map<String, Object>();
        Object parsed = JSON.deserializeUntyped(body);
        return parsed instanceof Map<String, Object> ? (Map<String, Object>) parsed : new Map<String, Object>();
    }

    private static List<Object> listOf(Object value) {
        return value instanceof List<Object> ? (List<Object>) value : new List<Object>();
    }

    private static String providerLabel(String provider) {
        switch on provider {
            when 'hubspot' { return 'HubSpot'; }
            when 'monday' { return 'Monday'; }
            when 'zoho' { return 'Zoho'; }
            when else { return provider; }
        }
    }

    private static String errorText(List<Database.Error> errors) {
        List<String> parts = new List<String>();
        for (Database.Error e : errors) parts.add(e.getMessage());
        return String.join(parts, '; ');
    }

    private void addLog(String method, Pull p, String message, String type, String detail) {
        String context = p == null ? '' : 'Provider: ' + p.provider + ' | Object: ' + p.crmObject + ' | Direction: CRM -> Salesforce\n';
        System.debug('CrmInboundSyncService.' + method + ': ' + message);
        logs.add(new Generic_Log__c(
            Class_Name__c = 'CrmInboundSyncService',
            Class_Method__c = method,
            Error_Message__c = message == null ? null : message.left(1000),
            Exception_Type__c = type,
            Additional_Error_Information__c = (context + (detail == null ? '' : detail)).left(32768),
            Severity__c = 'High',
            User_Id__c = UserInfo.getUserId(),
            User_Name__c = UserInfo.getUserName()
        ));
    }
}
