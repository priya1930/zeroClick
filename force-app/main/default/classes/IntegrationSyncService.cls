/**
 * Class Name      : IntegrationSyncService
 * Last Modified On: Nov 13, 2026
 * Description     : Builds CRM sync requests from Integration_Field_Mapping__c when records change
 *                   and hands them to CRMCalloutQueueable.
 *
 * Oct 28, 2026 fix (HubSpot sync):
 *  - Uses ALL field mappings of the object (it read only the first one before, LIMIT 1).
 *  - Supports more than one provider / CRM object mapped to the same Salesforce object.
 *  - Does not enqueue an empty job, and does not exceed the queueable limit.
 *
 * Nov 13, 2026 (HubSpot, Monday, Zoho):
 *  - Each request carries the Salesforce object, record Id and record name, so the CRM record can
 *    be linked (CRM_Sync_Link__c) and later updated or deleted instead of duplicated.
 *  - Only CRMs that are connected (Integration_Status__c.Is_Connected__c) get requests.
 *  - An update is only sent when one of the mapped fields changed.
 *
 * Nov 18, 2026 (CRM -> Salesforce):
 *  - CrmInboundSyncService saves Leads that came from a CRM between startCollecting() and
 *    stopCollecting(): those Leads are not sent back to the CRM they came from, and the requests for
 *    the other CRMs are returned to it (one job at the end) instead of being enqueued here.
 */
public with sharing class IntegrationSyncService {

    @TestVisible private static List<CRMCalloutRequest> lastRequests = new List<CRMCalloutRequest>();

    /** Lets tests sync to providers without an Integration_Status__c row. */
    @TestVisible private static Boolean skipConnectionCheck = false;

    /** CRMs whose records are being saved into Salesforce right now: nothing is sent back to them. */
    private static Set<String> sourceProviders = new Set<String>();
    /** While not null, requests are collected here instead of being enqueued. */
    private static List<CRMCalloutRequest> collected;

    /** Records saved until stopCollecting() came from these CRMs (lower-case names). */
    public static void startCollecting(Set<String> providers) {
        sourceProviders = new Set<String>();
        if (providers != null) {
            for (String provider : providers) {
                if (String.isNotBlank(provider)) sourceProviders.add(provider.trim().toLowerCase());
            }
        }
        collected = new List<CRMCalloutRequest>();
    }

    /** Ends collecting and returns the requests built meanwhile (for the other CRMs). */
    public static List<CRMCalloutRequest> stopCollecting() {
        List<CRMCalloutRequest> result = collected == null ? new List<CRMCalloutRequest>() : collected;
        collected = null;
        sourceProviders = new Set<String>();
        return result;
    }

    public static void handleInsert(String objectName, List<SObject> records){
        syncRecords(objectName, records, null, 'CREATE');
    }

    public static void handleUpdate(String objectName, List<SObject> records, Map<Id,SObject> oldMap){
        syncRecords(objectName, records, oldMap, 'UPDATE');
    }

    public static void handleDelete(String objectName, List<SObject> records){
        syncRecords(objectName, records, null, 'DELETE');
    }

    public static void handleUndelete(String objectName, List<SObject> records){
        syncRecords(objectName, records, null, 'UNDELETE');
    }

    public class CRMCalloutRequest {
        public String provider;
        public String crmObject;
        public Map<String, Object> payload;
        public String operation;
        /** Salesforce object API name, e.g. Lead. */
        public String sfObject;
        /** Id of the Salesforce record (null for requests built by hand). */
        public Id recordId;
        /** Readable name of the record, used where a CRM needs one (e.g. a Monday item name). */
        public String recordName;

        public CRMCalloutRequest(String provider, String crmObject, Map<String, Object> payload, String operation) {
            this.provider = provider;
            this.crmObject = crmObject;
            this.payload = payload;
            this.operation = operation;
        }
    }

    private static void syncRecords(String objectName, List<SObject> records, Map<Id, SObject> oldMap, String operation){
        lastRequests = new List<CRMCalloutRequest>();
        if (String.isBlank(objectName) || records == null || records.isEmpty()) return;

        List<Integration_Field_Mapping__c> mappings = [
            SELECT Salesforce_Field__c, CRM_Field__c, CRM_Object__c, Provider__c
            FROM Integration_Field_Mapping__c
            WHERE Salesforce_Object__c = :objectName
            ORDER BY CreatedDate
        ];
        if (mappings.isEmpty()) return;

        Set<String> connected = connectedProviders();

        // Group the mappings by provider + CRM object
        Map<String, List<Integration_Field_Mapping__c>> mappingsByTarget = new Map<String, List<Integration_Field_Mapping__c>>();
        for (Integration_Field_Mapping__c m : mappings) {
            if (String.isBlank(m.Provider__c) || String.isBlank(m.CRM_Object__c)
                || String.isBlank(m.Salesforce_Field__c) || String.isBlank(m.CRM_Field__c)) continue;
            if (!skipConnectionCheck && !connected.contains(m.Provider__c.toLowerCase())) continue;
            // The record came from this CRM: do not send it back.
            if (sourceProviders.contains(m.Provider__c.trim().toLowerCase())) continue;
            String key = m.Provider__c.toLowerCase() + '|' + m.CRM_Object__c;
            if (!mappingsByTarget.containsKey(key)) mappingsByTarget.put(key, new List<Integration_Field_Mapping__c>());
            mappingsByTarget.get(key).add(m);
        }
        if (mappingsByTarget.isEmpty()) return;

        Map<String, SObjectField> describeFields = Schema.getGlobalDescribe().get(objectName).getDescribe().fields.getMap();
        Map<String, String> apiNameByLabel = new Map<String, String>();
        for (String apiName : describeFields.keySet()) {
            String label = describeFields.get(apiName).getDescribe().getLabel();
            if (!apiNameByLabel.containsKey(label)) apiNameByLabel.put(label, apiName);
        }

        List<CRMCalloutRequest> requests = new List<CRMCalloutRequest>();

        for (List<Integration_Field_Mapping__c> targetMappings : mappingsByTarget.values()) {
            for (SObject rec : records) {
                Map<String, Object> payload = new Map<String, Object>();
                Boolean changed = oldMap == null;
                SObject oldRec = oldMap == null ? null : oldMap.get((Id) safeGet(rec, 'Id'));
                for (Integration_Field_Mapping__c mapRec : targetMappings) {
                    Object value = getValue(rec, objectName, mapRec.Salesforce_Field__c, describeFields, apiNameByLabel);
                    payload.put(mapRec.CRM_Field__c, value);
                    if (!changed) {
                        Object oldValue = oldRec == null ? null
                            : getValue(oldRec, objectName, mapRec.Salesforce_Field__c, describeFields, apiNameByLabel);
                        changed = oldRec == null || !sameValue(value, oldValue);
                    }
                }
                // Nothing the CRM receives has changed (e.g. only an unmapped field was edited).
                if (!changed) continue;

                CRMCalloutRequest request = new CRMCalloutRequest(
                    targetMappings[0].Provider__c, targetMappings[0].CRM_Object__c, payload, operation);
                request.sfObject = objectName;
                request.recordId = (Id) safeGet(rec, 'Id');
                request.recordName = recordName(rec, objectName);
                requests.add(request);
            }
        }

        lastRequests = requests;
        if (requests.isEmpty()) return;

        if (collected != null) {
            collected.addAll(requests);
            return;
        }

        if (Limits.getQueueableJobs() < Limits.getLimitQueueableJobs()) {
            System.enqueueJob(new CRMCalloutQueueable(requests));
        } else {
            System.debug('IntegrationSyncService: queueable limit reached, CRM sync skipped for ' + objectName);
        }
    }

    /** Providers that are connected right now, in lowercase. */
    private static Set<String> connectedProviders() {
        Set<String> result = new Set<String>();
        for (Integration_Status__c status : [SELECT Name FROM Integration_Status__c WHERE Is_Connected__c = true]) {
            if (String.isNotBlank(status.Name)) result.add(status.Name.toLowerCase());
        }
        return result;
    }

    /** A readable name: First + Last name for people, Subject for tasks, otherwise the Name field. */
    private static String recordName(SObject rec, String objectName) {
        if (objectName == 'Lead' || objectName == 'Contact') {
            String fullName = (((String) safeGet(rec, 'FirstName') == null ? '' : (String) safeGet(rec, 'FirstName'))
                + ' ' + ((String) safeGet(rec, 'LastName') == null ? '' : (String) safeGet(rec, 'LastName'))).trim();
            if (String.isNotBlank(fullName)) return fullName;
        }
        if (objectName == 'Task' || objectName == 'Event') {
            Object subject = safeGet(rec, 'Subject');
            if (subject != null) return String.valueOf(subject);
        }
        Object name = safeGet(rec, 'Name');
        return name == null ? null : String.valueOf(name);
    }

    private static Object getValue(SObject rec, String objectName, String sfField,
                                   Map<String, SObjectField> describeFields, Map<String, String> apiNameByLabel) {
        if (sfField == 'Full Name' && (objectName == 'Contact' || objectName == 'Lead')) {
            String firstName = (String) safeGet(rec, 'FirstName');
            String lastName  = (String) safeGet(rec, 'LastName');
            return ((firstName != null ? firstName : '') + ' ' + (lastName != null ? lastName : '')).trim();
        }
        if (describeFields.containsKey(sfField.toLowerCase())) {
            return safeGet(rec, sfField);
        }
        if (apiNameByLabel.containsKey(sfField)) {
            return safeGet(rec, apiNameByLabel.get(sfField));
        }
        return null;
    }

    /** Exact comparison (Apex == on text ignores case, so "acme" -> "Acme" would not count as a change). */
    private static Boolean sameValue(Object a, Object b) {
        if (a == null || b == null) return a == null && b == null;
        return String.valueOf(a).equals(String.valueOf(b));
    }

    /** Returns null instead of failing when the field was not loaded on the record. */
    private static Object safeGet(SObject rec, String fieldName) {
        try {
            return rec.get(fieldName);
        } catch (SObjectException e) {
            return null;
        }
    }
}
