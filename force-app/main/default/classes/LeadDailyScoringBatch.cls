/**
 * End-of-day lead scoring, tuned to spend as few LLM tokens as possible.
 *
 * Token savers:
 *  1. Only leads with a blank Description are scored. Leads your flow already
 *     scored on create are skipped before any LLM call (they cost 0 tokens here).
 *     Description is a long text field and can't be filtered in SOQL, so this
 *     check happens in execute() instead of the query.
 *  2. Leads with no scoring data at all are skipped instead of sent to the LLM,
 *     since a score built on empty fields is meaningless anyway.
 *  3. Saving a score never triggers a second prompt call: the flow's re-scoring
 *     branch ignores updates where LeadScore__c changes.
 *
 * Results are saved exactly like the flow saves them: each prompt response is
 * passed to flowInvocableMethod.updateFields, which parses the JSON and fills
 * LeadScore__c, Lead_Category__c, Description, Missing_Parameters__c, Next__c
 * and Conversion_Strategy__c.
 *
 * Debug logging: every line starts with [LeadScoringBatch]. To see them, add a
 * trace flag (Setup > Debug Logs) for the user who runs or schedules the batch,
 * then filter the log for "[LeadScoringBatch]".
 *
 * Schedule once (Anonymous Apex), daily at 11:00 PM in the scheduling user's time zone:
 *   System.schedule('Daily Lead Scoring', '0 0 23 * * ?', new LeadDailyScoringBatch());
 *
 * Run manually for today:
 *   Database.executeBatch(new LeadDailyScoringBatch(), LeadDailyScoringBatch.BATCH_SIZE);
 *
 * Test run on only the first 20 of today's leads:
 *   Database.executeBatch(new LeadDailyScoringBatch(Date.today(), 20), LeadDailyScoringBatch.BATCH_SIZE);
 *
 * Large backlog: split a day's unscored leads across up to 5 jobs that run at the same time
 * (each lead is one prompt call of ~10 s, so parallel jobs are the only way to go faster;
 * a bigger chunk size just hits the 120 s callout limit per chunk):
 *   LeadDailyScoringBatch.runInParallel(Date.newInstance(2026, 9, 28), 5);
 */
public with sharing class LeadDailyScoringBatch
    implements Database.Batchable<SObject>, Database.AllowsCallouts, Database.Stateful, Schedulable {

    public static final String TEMPLATE_NAME = 'Lead_Scoring_Engine';
    public static final String TEMPLATE_INPUT = 'Input:Lead'; // must match the template's input API name
    public static final Integer BATCH_SIZE = 10;              // one LLM call per lead; keep this small
    private static final Integer MAX_LOGGED_FAILURES = 200;
    private static final Integer LOG_PREVIEW_CHARS = 200;     // how much of each LLM response to show in the log
    private static final String TAG = '[LeadScoringBatch] ';

    @TestVisible
    private static String mockResponse;

    private final Date runDate;
    private final Integer maxLeads;   // null = all of the day's leads
    private final Id fromId;          // optional slice start (inclusive); null = no lower bound
    private final Id toId;            // optional slice end (inclusive); null = no upper bound
    private Integer chunkNumber = 0;
    private Integer leadsSeen = 0;
    private Integer llmCalls = 0;
    private Long llmMillis = 0;
    private Integer scored = 0;
    private Integer skippedAlreadyScored = 0;
    private Integer skippedNoData = 0;
    private Integer failed = 0;
    private List<String> failures = new List<String>();

    public LeadDailyScoringBatch() {
        this(Date.today());
    }

    public LeadDailyScoringBatch(Date runDate) {
        this(runDate, null);
    }

    /** maxLeads limits how many of the day's leads are picked up (for test runs). */
    public LeadDailyScoringBatch(Date runDate, Integer maxLeads) {
        this(runDate, maxLeads, null, null);
    }

    /** Scores only the leads whose Id is between fromId and toId (inclusive). Used by runInParallel. */
    public LeadDailyScoringBatch(Date runDate, Integer maxLeads, Id fromId, Id toId) {
        this.runDate = runDate;
        this.maxLeads = maxLeads;
        this.fromId = fromId;
        this.toId = toId;
        log('Constructed for run date ' + runDate + (maxLeads == null ? ' (all leads)' : ' (max ' + maxLeads + ' leads)')
            + (fromId == null && toId == null ? '' : ' | slice ' + fromId + ' .. ' + toId));
    }

    /**
     * Splits the run date's unscored leads into equal Id ranges and starts one batch job per range.
     * Salesforce runs up to 5 batch jobs at once. Returns the AsyncApexJob Ids.
     */
    public static List<Id> runInParallel(Date runDate, Integer jobs) {
        Datetime dayStart = Datetime.newInstance(runDate, Time.newInstance(0, 0, 0, 0));
        Datetime dayEnd = dayStart.addDays(1);
        List<Id> ids = new List<Id>();
        for (Lead l : [
            SELECT Id FROM Lead
            WHERE CreatedDate >= :dayStart AND CreatedDate < :dayEnd
              AND IsConverted = false AND (LeadScore__c = null OR LeadScore__c = 0)
            ORDER BY Id
            LIMIT 49000
        ]) {
            ids.add(l.Id);
        }
        List<Id> jobIds = new List<Id>();
        for (List<Id> range : sliceBoundaries(ids, Math.min(Math.max(jobs, 1), 5))) {
            jobIds.add(Database.executeBatch(new LeadDailyScoringBatch(runDate, null, range[0], range[1]), BATCH_SIZE));
        }
        log('runInParallel: ' + ids.size() + ' unscored leads split across ' + jobIds.size() + ' jobs: ' + jobIds);
        return jobIds;
    }

    /** Splits a sorted Id list into up to `parts` [first, last] ranges of near-equal size. */
    @TestVisible
    private static List<List<Id>> sliceBoundaries(List<Id> sortedIds, Integer parts) {
        List<List<Id>> ranges = new List<List<Id>>();
        Integer n = sortedIds.size();
        if (n == 0) {
            return ranges;
        }
        parts = Math.min(parts, n);
        for (Integer p = 0; p < parts; p++) {
            Integer first = (p * n) / parts;
            Integer last = ((p + 1) * n) / parts - 1;
            ranges.add(new List<Id>{ sortedIds[first], sortedIds[last] });
        }
        return ranges;
    }

    // Schedulable: capture "today" when the job fires, so the batch still
    // targets the right day even if it waits in the queue past midnight.
    public void execute(SchedulableContext sc) {
        log('Scheduled job fired. CronTrigger Id: ' + sc.getTriggerId() + ', user: ' + UserInfo.getUserName()
            + ', time zone: ' + UserInfo.getTimeZone().getID());
        Id jobId = Database.executeBatch(new LeadDailyScoringBatch(Date.today()), BATCH_SIZE);
        log('Batch queued. AsyncApexJob Id: ' + jobId + ', batch size: ' + BATCH_SIZE);
    }

    public Database.QueryLocator start(Database.BatchableContext bc) {
        // Day boundaries in the running user's time zone.
        Datetime dayStart = Datetime.newInstance(runDate, Time.newInstance(0, 0, 0, 0));
        Datetime dayEnd = dayStart.addDays(1);

        log('START. Job Id: ' + bc.getJobId()
            + ' | run date: ' + runDate
            + ' | running user: ' + UserInfo.getUserName()
            + ' | user time zone: ' + UserInfo.getTimeZone().getID());
        log('START. Selecting unconverted leads with CreatedDate >= ' + dayStart.formatGmt('yyyy-MM-dd HH:mm:ss')
            + ' GMT and < ' + dayEnd.formatGmt('yyyy-MM-dd HH:mm:ss') + ' GMT');
        log('START. Template: ' + TEMPLATE_NAME + ' | input: ' + TEMPLATE_INPUT
            + ' | batch size: ' + BATCH_SIZE
            + ' | lead limit: ' + (maxLeads == null ? 'none' : String.valueOf(maxLeads)));

        Integer rowLimit = maxLeads == null ? 50000000 : maxLeads;
        // Unscored leads have LeadScore__c blank or 0 (the field defaults to 0; a real score is never
        // below 21). Leads already scored by the flow or an earlier run are never read.
        String soql = 'SELECT Id, Name, Description, AnnualRevenue, NumberOfEmployees, Funding_Amount__c, Industry,'
            + ' Technology__c, ProductInterest__c, Workforce_Size__c, Lead_Category__c'
            + ' FROM Lead'
            + ' WHERE CreatedDate >= :dayStart AND CreatedDate < :dayEnd'
            + ' AND IsConverted = false AND (LeadScore__c = null OR LeadScore__c = 0)'
            + (fromId != null ? ' AND Id >= :fromId' : '')
            + (toId != null ? ' AND Id <= :toId' : '')
            + ' ORDER BY Id LIMIT :rowLimit';
        return Database.getQueryLocatorWithBinds(soql, new Map<String, Object>{
            'dayStart' => dayStart, 'dayEnd' => dayEnd, 'fromId' => fromId, 'toId' => toId, 'rowLimit' => rowLimit
        }, AccessLevel.SYSTEM_MODE);
    }

    public void execute(Database.BatchableContext bc, List<Lead> scope) {
        chunkNumber++;
        Long chunkStart = System.currentTimeMillis();
        log('CHUNK ' + chunkNumber + ' started. Job Id: ' + bc.getJobId() + ' | leads in chunk: ' + scope.size());

        // 1. All prompt calls first (they count as callouts)...
        List<flowInvocableMethod.InputRequest> responses = new List<flowInvocableMethod.InputRequest>();
        for (Lead l : scope) {
            leadsSeen++;
            String who = l.Id + ' (' + l.Name + ')';

            if (String.isNotBlank(l.Description)) {   // saver #1: already scored by the flow
                skippedAlreadyScored++;
                log('  SKIP ' + who + ': Description already filled, no LLM call.');
                continue;
            }
            if (!hasScoringData(l)) {   // saver #2: no LLM call for empty leads
                skippedNoData++;
                log('  SKIP ' + who + ': no scoring fields filled, no LLM call.');
                continue;
            }

            log('  CALL ' + who + ': sending to ' + TEMPLATE_NAME + ' | ' + describeInputs(l));
            Long callStart = System.currentTimeMillis();
            try {
                llmCalls++;
                String text = generate(l.Id);
                Long took = System.currentTimeMillis() - callStart;
                llmMillis += took;

                if (String.isBlank(text)) {
                    log('  FAIL ' + who + ': empty response after ' + took + ' ms.');
                    logFailure(l.Id, 'empty response from prompt template');
                    continue;
                }
                log('  OK   ' + who + ': ' + text.length() + ' chars in ' + took + ' ms. Preview: '
                    + preview(text));
                flowInvocableMethod.InputRequest req = new flowInvocableMethod.InputRequest();
                req.recordId = l.Id;
                req.promptResponse = text;
                responses.add(req);
            } catch (Exception e) {
                Long took = System.currentTimeMillis() - callStart;
                llmMillis += took;
                log('  FAIL ' + who + ' after ' + took + ' ms: ' + e.getTypeName() + ': ' + e.getMessage()
                    + '\n' + e.getStackTraceString());
                logFailure(l.Id, e.getTypeName() + ': ' + e.getMessage());
            }
        }

        // 2. ...then save them the same way the flow does: one call to your parser,
        //    which turns the JSON into LeadScore__c, Lead_Category__c, Description etc. in one update.
        if (responses.isEmpty()) {
            log('CHUNK ' + chunkNumber + ': nothing to save.');
        } else {
            log('CHUNK ' + chunkNumber + ': passing ' + responses.size() + ' response(s) to flowInvocableMethod.updateFields');
            try {
                flowInvocableMethod.updateFields(responses);
            } catch (Exception e) {
                log('  PARSER ERROR: ' + e.getTypeName() + ': ' + e.getMessage() + '\n' + e.getStackTraceString());
            }

            // The parser doesn't report per-lead results, so read the leads back to confirm what was saved.
            Set<Id> ids = new Set<Id>();
            for (flowInvocableMethod.InputRequest r : responses) {
                ids.add(r.recordId);
            }
            for (Lead saved : [SELECT Id, Name, LeadScore__c, Lead_Category__c, Description FROM Lead WHERE Id IN :ids]) {
                if (String.isNotBlank(saved.Description)) {
                    scored++;
                    log('  SAVED ' + saved.Id + ' (' + saved.Name + '): LeadScore__c=' + saved.LeadScore__c
                        + ', Lead_Category__c=' + saved.Lead_Category__c);
                } else {
                    log('  NOT SAVED ' + saved.Id + ' (' + saved.Name + '): the parser could not read the response'
                        + ' (not valid JSON, or the update failed). See the OK line above for the response preview.'
                        + ' The lead stays unscored and will be retried on the next run.');
                    logFailure(saved.Id, 'response could not be parsed or saved by flowInvocableMethod');
                }
            }
        }

        log('CHUNK ' + chunkNumber + ' done in ' + (System.currentTimeMillis() - chunkStart) + ' ms'
            + ' | callouts used: ' + Limits.getCallouts() + '/' + Limits.getLimitCallouts()
            + ' | CPU: ' + Limits.getCpuTime() + '/' + Limits.getLimitCpuTime() + ' ms'
            + ' | heap: ' + Limits.getHeapSize() + '/' + Limits.getLimitHeapSize());
        log('RUNNING TOTALS: seen ' + leadsSeen + ', LLM calls ' + llmCalls + ', scored ' + scored
            + ', already scored ' + skippedAlreadyScored + ', no data ' + skippedNoData + ', failed ' + failed);
    }

    public void finish(Database.BatchableContext bc) {
        List<AsyncApexJob> jobs = [
            SELECT Status, JobItemsProcessed, TotalJobItems, NumberOfErrors, ExtendedStatus
            FROM AsyncApexJob WHERE Id = :bc.getJobId()
        ];
        if (!jobs.isEmpty()) {
            AsyncApexJob job = jobs[0];
            log('FINISH. Job Id: ' + bc.getJobId() + ' | status: ' + job.Status
                + ' | chunks processed: ' + job.JobItemsProcessed + '/' + job.TotalJobItems
                + ' | chunk errors: ' + job.NumberOfErrors
                + (String.isNotBlank(job.ExtendedStatus) ? ' | ' + job.ExtendedStatus : ''));
        }
        Long avgMillis = llmCalls == 0 ? 0L : llmMillis / llmCalls;
        log('FINISH. Average LLM call time: ' + avgMillis + ' ms over ' + llmCalls + ' call(s)');

        String body = 'Lead scoring for ' + runDate.format() + ': '
            + leadsSeen + ' leads checked, '
            + llmCalls + ' LLM calls, '
            + scored + ' scored, ' + skippedAlreadyScored + ' already scored, '
            + skippedNoData + ' skipped (no scoring data), '
            + failed + ' failed.';
        if (!failures.isEmpty()) {
            body += '\n\nFailures' + (failed > failures.size() ? ' (first ' + failures.size() + ')' : '')
                + ':\n' + String.join(failures, '\n');
        }
        log('FINISH. ' + body);

        // Stay quiet on days with nothing to report.
        if (scored == 0 && failed == 0) {
            log('FINISH. Nothing scored and nothing failed, so no summary email.');
            return;
        }
        try {
            Messaging.SingleEmailMessage mail = new Messaging.SingleEmailMessage();
            mail.setTargetObjectId(UserInfo.getUserId());
            mail.setSaveAsActivity(false);
            mail.setSubject('Daily lead scoring: ' + scored + ' scored, ' + failed + ' failed');
            mail.setPlainTextBody(body);
            if (!Test.isRunningTest()) {
                Messaging.sendEmail(new List<Messaging.SingleEmailMessage>{ mail });
            }
            log('FINISH. Summary email sent to ' + UserInfo.getUserEmail());
        } catch (Exception e) {
            log('FINISH. Could not send summary email: ' + e.getTypeName() + ': ' + e.getMessage());
        }
    }

    /** A lead is worth scoring only if at least one scoring field has a value. */
    @TestVisible
    private static Boolean hasScoringData(Lead l) {
        return l.AnnualRevenue != null
            || l.NumberOfEmployees != null
            || l.Funding_Amount__c != null
            || String.isNotBlank(l.Industry)
            || String.isNotBlank(l.Technology__c)
            || String.isNotBlank(l.ProductInterest__c)
            || l.Workforce_Size__c != null
            || String.isNotBlank(l.Lead_Category__c);
    }

    private static String generate(Id leadId) {
        if (Test.isRunningTest()) {
            return mockResponse;
        }
        ConnectApi.WrappedValue leadInput = new ConnectApi.WrappedValue();
        leadInput.value = new Map<String, String>{ 'id' => leadId };

        ConnectApi.EinsteinPromptTemplateGenerationsInput input = new ConnectApi.EinsteinPromptTemplateGenerationsInput();
        input.inputParams = new Map<String, ConnectApi.WrappedValue>{ TEMPLATE_INPUT => leadInput };
        input.additionalConfig = new ConnectApi.EinsteinLlmAdditionalConfigInput();
        input.additionalConfig.applicationName = 'PromptBuilderPreview';
        // No maxTokens override: the template's full JSON report needs its normal output length.
        // A low cap makes the model return an empty response. To spend fewer tokens, shorten
        // the output the template asks for instead.
        input.isPreview = false;

        ConnectApi.EinsteinPromptTemplateGenerationsRepresentation output =
            ConnectApi.EinsteinLLM.generateMessagesForPromptTemplate(TEMPLATE_NAME, input);
        if (output.generations == null || output.generations.isEmpty()) {
            log('  generateMessagesForPromptTemplate returned no generations for ' + leadId);
            return null;
        }
        if (String.isBlank(output.generations[0].text)) {
            log('  generateMessagesForPromptTemplate returned a generation with empty text for ' + leadId);
        }
        return output.generations[0].text;
    }

    private static String describeInputs(Lead l) {
        return 'Industry=' + l.Industry
            + ', Revenue=' + l.AnnualRevenue
            + ', Employees=' + l.NumberOfEmployees
            + ', Workforce=' + l.Workforce_Size__c
            + ', Funding=' + l.Funding_Amount__c
            + ', Category=' + l.Lead_Category__c
            + ', Product=' + l.ProductInterest__c
            + ', Tech=' + l.Technology__c;
    }

    private static String preview(String text) {
        String flat = text.normalizeSpace();
        return flat.length() > LOG_PREVIEW_CHARS ? flat.left(LOG_PREVIEW_CHARS) + '...' : flat;
    }

    private static void log(String message) {
        System.debug(LoggingLevel.INFO, TAG + message);
    }

    private void logFailure(Id leadId, String message) {
        failed++;
        if (failures.size() < MAX_LOGGED_FAILURES) {
            failures.add(leadId + ': ' + message);
        }
    }
}