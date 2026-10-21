/**
 * Marks leads created in a bulk insert so the "Populate Description in Lead Object"
 * flow skips the per-record AI scoring call. The nightly LeadDailyScoringBatch
 * picks these leads up (Description is still blank) and scores them in bulk.
 *
 * Runs before save, so the value is already on the record when the after-save flow runs.
 */
trigger LeadBulkInsertFlag on Lead (before insert) {
    // More than this many leads in one save counts as a bulk insert.
    // 1 means any multi-record insert; a single lead from the UI or Web-to-Lead is scored immediately.
    final Integer BULK_THRESHOLD = 1;

    Boolean isBulk = Trigger.new.size() > BULK_THRESHOLD;
    for (Lead l : Trigger.new) {
        l.Bulk_Inserted__c = isBulk;
    }
}