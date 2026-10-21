/**
 * Agent action 'Enrich Lead from the Web'.
 *
 * 1. Reads the company's own website (homepage plus up to 3 About / Team / Contact pages) with a plain HTTP GET.
 * 2. Sends the lead data and that text to the Lead_Web_Enrichment prompt template, which extracts only
 *    facts present in the text and returns JSON with source URLs.
 * 3. Validates the JSON (picklist values, numbers only with a source) and saves everything to the Lead
 *    in ONE update. If a scoring field changed, the scoring flow re-scores once.
 *
 * No third-party API is used. Each company domain must be listed in Remote Site Settings.
 *
 * Default: fills blank standard fields only; the research fields (overview, key people,
 * published contacts, news, sources) are always refreshed. Leads enriched in the last
 * RECENT_DAYS days are skipped unless forced.
 */
public with sharing class LeadWebEnrichmentAction {

    public static final String TEMPLATE_NAME = 'Lead_Web_Enrichment';
    public static final Integer RECENT_DAYS = 30;
    private static final Integer MAX_SUBPAGES = 3;
    private static final Integer MAX_RESEARCH_CHARS = 30000;
    private static final Long CALLOUT_BUDGET_MS = 75000; // stop reading pages after this, leave time for the LLM
    private static final String TAG = '[LeadEnrichment] ';
    private static final String NL = String.fromCharArray(new List<Integer>{ 10 });

    // Fields where numbers are only accepted with a source URL from the template.
    private static final Set<String> SOURCED_FIELDS = new Set<String>{
        'AnnualRevenue', 'NumberOfEmployees', 'Funding_Amount__c', 'Funding_Date__c'
    };
    private static final List<String> STANDARD_TARGETS = new List<String>{
        'Industry', 'AnnualRevenue', 'NumberOfEmployees', 'Funding_Amount__c', 'Funding__c', 'Funding_Date__c',
        'Technology__c', 'Website', 'Phone', 'Company_City__c', 'LinkedIn_URL__c', 'Instagram__c', 'Title'
    };

    @TestVisible
    private static String mockGeneration;

    public class Request {
        @InvocableVariable(label='Lead Id' description='Id of the Lead to enrich.' required=true)
        public Id leadId;

        @InvocableVariable(label='Overwrite Existing Values' description='True only when the user explicitly asks to replace values already on the lead. Default false: fill blank fields only.')
        public Boolean overwrite;

        @InvocableVariable(label='Force Re-enrich' description='True only when the user explicitly asks to enrich again although the lead was enriched recently.')
        public Boolean force;
    }

    public class Result {
        @InvocableVariable(label='Success')
        public Boolean success;

        @InvocableVariable(label='Fields Updated')
        public String fieldsUpdated;

        @InvocableVariable(label='Summary')
        public String summary;
    }

    public class EnrichmentException extends Exception {}

    @InvocableMethod(
        label='Enrich Lead from the Web'
        description='Reads the company website of the lead and fills company profile, industry, technologies, leadership, published contact details, revenue, funding, headcount and recent news on the Lead, with source links.'
        category='Lead Enrichment'
    )
    public static List<Result> enrich(List<Request> requests) {
        Set<Id> ids = new Set<Id>();
        for (Request r : requests) {
            if (r.leadId != null) {
                ids.add(r.leadId);
            }
        }
        Map<Id, Lead> leads = new Map<Id, Lead>([
            SELECT Id, FirstName, LastName, Name, Company, Email, Website, Phone, Title, City, Country,
                   Industry, AnnualRevenue, NumberOfEmployees, Funding_Amount__c, Funding__c, Funding_Date__c,
                   Technology__c, Company_City__c, LinkedIn_URL__c, Instagram__c, Last_Enriched__c
            FROM Lead WHERE Id IN :ids
        ]);

        List<Result> results = new List<Result>();
        Map<Id, Result> resultById = new Map<Id, Result>();
        List<Lead> toSave = new List<Lead>();

        // Phase 1: every callout (website + LLM) before any DML.
        for (Request req : requests) {
            Result res = new Result();
            res.success = false;
            res.fieldsUpdated = '';
            results.add(res);

            Lead l = req.leadId == null ? null : leads.get(req.leadId);
            if (l == null) {
                res.summary = 'Lead not found or you do not have access to it.';
                continue;
            }
            if (req.force != true && l.Last_Enriched__c != null
                && l.Last_Enriched__c > System.now().addDays(-RECENT_DAYS)) {
                res.success = true;
                res.summary = 'Skipped: ' + l.Name + ' was already enriched on ' + l.Last_Enriched__c.format()
                    + '. Ask to force re-enrichment to run it again.';
                continue;
            }
            try {
                String research = gatherResearch(l);
                String raw = generate(research);
                Map<String, Object> parsed = parse(raw);
                Lead upd = new Lead(Id = l.Id);
                List<String> changed = applyResult(l, upd, parsed, req.overwrite == true);
                toSave.add(upd);
                resultById.put(l.Id, res);
                res.success = true;
                res.fieldsUpdated = String.join(changed, ', ');
                res.summary = describe(l, parsed, changed);
                log('Result for ' + l.Id + ': ' + res.summary);
            } catch (Exception e) {
                res.summary = 'Enrichment failed for ' + l.Name + ': ' + e.getMessage();
                log(res.summary + NL + e.getStackTraceString());
            }
        }

        // Phase 2: one update (re-scores each changed lead once through the scoring flow).
        if (!toSave.isEmpty()) {
            Database.SaveResult[] saves = Database.update(toSave, false);
            for (Integer i = 0; i < saves.size(); i++) {
                if (!saves[i].isSuccess()) {
                    Result res = resultById.get(toSave[i].Id);
                    res.success = false;
                    res.fieldsUpdated = '';
                    res.summary = 'Research finished but the Lead could not be saved: ' + saves[i].getErrors()[0].getMessage();
                    log(res.summary);
                }
            }
        }
        return results;
    }

    // ------------------------------------------------------------------ research

    @TestVisible
    private static String gatherResearch(Lead l) {
        Long started = System.currentTimeMillis();
        List<String> blocks = new List<String>();
        blocks.add('LEAD (current CRM values): Name: ' + l.Name + ' | Company: ' + l.Company
            + ' | Website: ' + l.Website + ' | Email: ' + l.Email + ' | Title: ' + l.Title
            + ' | City: ' + l.City + ' | Country: ' + l.Country + ' | Industry: ' + l.Industry);

        // The company's own website only. With no website and no work email there is nothing to read.
        String domain = WebResearchService.resolveDomain(l.Website, l.Email);
        if (domain == null) {
            blocks.add('WEBSITE: none on the lead and no work email to work out one from. Nothing was read.');
        } else {
            try {
                WebResearchService.WebPage home = WebResearchService.readPage('https://' + domain, true);
                blocks.add(formatPage(home));
                for (String sub : WebResearchService.pickSubpages(home, domain, MAX_SUBPAGES)) {
                    if (System.currentTimeMillis() - started > CALLOUT_BUDGET_MS) {
                        log('Callout time budget reached; skipping remaining pages.');
                        break;
                    }
                    try {
                        blocks.add(formatPage(WebResearchService.readPage(sub, false)));
                    } catch (WebResearchService.ResearchException e) {
                        log('Could not read ' + sub + ': ' + e.getMessage());
                    }
                }
            } catch (WebResearchService.ResearchException e) {
                blocks.add('WEBSITE https://' + domain + ' could not be read: ' + e.getMessage());
                log('Website not read for ' + l.Id + ': ' + e.getMessage());
            }
        }

        String research = String.join(blocks, NL + NL);
        log('Research gathered: ' + research.length() + ' chars in ' + (System.currentTimeMillis() - started) + ' ms');
        return research.left(MAX_RESEARCH_CHARS);
    }

    private static String formatPage(WebResearchService.WebPage p) {
        return '=== PAGE ' + p.url + (p.title != null ? ' (' + p.title + ')' : '') + ' ===' + NL
            + (String.isBlank(p.content) ? '(empty page)' : p.content);
    }

    // ------------------------------------------------------------------ LLM

    private static String generate(String research) {
        if (Test.isRunningTest()) {
            return mockGeneration;
        }
        ConnectApi.WrappedValue v = new ConnectApi.WrappedValue();
        v.value = research;
        ConnectApi.EinsteinPromptTemplateGenerationsInput input = new ConnectApi.EinsteinPromptTemplateGenerationsInput();
        input.inputParams = new Map<String, ConnectApi.WrappedValue>{ 'Input:Research' => v };
        input.additionalConfig = new ConnectApi.EinsteinLlmAdditionalConfigInput();
        input.additionalConfig.applicationName = 'PromptBuilderPreview';
        input.isPreview = false;
        Long started = System.currentTimeMillis();
        ConnectApi.EinsteinPromptTemplateGenerationsRepresentation out =
            ConnectApi.EinsteinLLM.generateMessagesForPromptTemplate(TEMPLATE_NAME, input);
        log('Prompt template answered in ' + (System.currentTimeMillis() - started) + ' ms');
        if (out.generations == null || out.generations.isEmpty() || String.isBlank(out.generations[0].text)) {
            throw new EnrichmentException('The Lead_Web_Enrichment prompt template returned an empty response.');
        }
        return out.generations[0].text;
    }

    @TestVisible
    private static Map<String, Object> parse(String text) {
        Integer s = text == null ? -1 : text.indexOf('{');
        Integer e = text == null ? -1 : text.lastIndexOf('}');
        if (s < 0 || e <= s) {
            throw new EnrichmentException('The prompt template did not return JSON.');
        }
        return (Map<String, Object>) JSON.deserializeUntyped(text.substring(s, e + 1));
    }

    // ------------------------------------------------------------------ mapping

    /** Copies validated values onto upd. Returns the API names of fields that changed. */
    @TestVisible
    private static List<String> applyResult(Lead existing, Lead upd, Map<String, Object> parsed, Boolean overwrite) {
        List<String> changed = new List<String>();
        Boolean found = parsed.get('company_found') != false;
        Map<String, Object> fields = asMap(parsed.get('fields'));
        Map<String, Object> sources = asMap(parsed.get('field_sources'));
        if (sources == null) {
            sources = new Map<String, Object>();
        }
        Map<String, Schema.SObjectField> fieldMap = Lead.SObjectType.getDescribe().fields.getMap();

        if (found && fields != null) {
            for (String f : STANDARD_TARGETS) {
                if (!fields.containsKey(f) || !fieldMap.containsKey(f.toLowerCase())) {
                    continue;
                }
                if (SOURCED_FIELDS.contains(f) && str(sources.get(f)) == null) {
                    continue; // number/date without a source URL is not trusted
                }
                Schema.DescribeFieldResult d = fieldMap.get(f.toLowerCase()).getDescribe();
                Object value = coerce(d, fields.get(f));
                if (value == null || !d.isUpdateable()) {
                    continue;
                }
                Object current = existing.get(f);
                Boolean blank = current == null || (current instanceof String && String.isBlank((String) current));
                if (!blank && !overwrite) {
                    continue;
                }
                if (current != null && String.valueOf(current) == String.valueOf(value)) {
                    continue;
                }
                upd.put(f, value);
                changed.add(f);
            }
        }

        // Research fields are always refreshed with the latest findings.
        putText(upd, changed, 'Company_Overview__c', found ? str(parsed.get('company_overview')) : null);
        putText(upd, changed, 'Key_People__c', joinObjects(parsed.get('key_people'), new List<String>{ 'name', 'title' }, ' - '));
        putText(upd, changed, 'Published_Contacts__c', joinObjects(parsed.get('published_contacts'), new List<String>{ 'label', 'value' }, ': '));
        putText(upd, changed, 'Recent_News__c', joinObjects(parsed.get('recent_news'), new List<String>{ 'date', 'headline' }, ' | '));
        Object srcList = parsed.get('sources');
        if (srcList instanceof List<Object>) {
            List<String> urls = new List<String>();
            for (Object o : (List<Object>) srcList) {
                if (str(o) != null) {
                    urls.add(str(o));
                }
            }
            putText(upd, changed, 'Enrichment_Sources__c', urls.isEmpty() ? null : String.join(urls, NL));
        }
        upd.put('Last_Enriched__c', System.now());
        return changed;
    }

    @TestVisible
    private static Object coerce(Schema.DescribeFieldResult d, Object raw) {
        if (raw == null) {
            return null;
        }
        switch on d.getType() {
            when PICKLIST {
                return matchPicklist(d, str(raw));
            }
            when MULTIPICKLIST {
                List<Object> items = raw instanceof List<Object> ? (List<Object>) raw
                    : (List<Object>) String.valueOf(raw).split(';');
                List<String> keep = new List<String>();
                for (Object o : items) {
                    String m = matchPicklist(d, str(o));
                    if (m != null && !keep.contains(m)) {
                        keep.add(m);
                    }
                }
                return keep.isEmpty() ? null : String.join(keep, ';');
            }
            when CURRENCY, DOUBLE, PERCENT {
                Decimal n = toDecimal(raw);
                return n == null || n <= 0 ? null : n;
            }
            when INTEGER {
                Decimal n = toDecimal(raw);
                return n == null || n <= 0 ? null : (Object) n.intValue();
            }
            when DATE {
                String s = str(raw);
                try {
                    return s == null || s.length() < 10 ? null : Date.valueOf(s.left(10));
                } catch (Exception e) {
                    return null;
                }
            }
            when URL {
                String s = str(raw);
                return s == null || !s.startsWithIgnoreCase('http') ? null : s.left(d.getLength());
            }
            when STRING, PHONE, TEXTAREA, EMAIL {
                String s = str(raw);
                return s == null ? null : s.left(d.getLength());
            }
            when else {
                return null;
            }
        }
    }

    private static String matchPicklist(Schema.DescribeFieldResult d, String s) {
        if (s == null) {
            return null;
        }
        for (Schema.PicklistEntry p : d.getPicklistValues()) {
            if (p.isActive() && (p.getValue().equalsIgnoreCase(s) || p.getLabel().equalsIgnoreCase(s))) {
                return p.getValue();
            }
        }
        return null;
    }

    private static Decimal toDecimal(Object raw) {
        if (raw instanceof Decimal) {
            return (Decimal) raw;
        }
        if (raw instanceof Integer || raw instanceof Long || raw instanceof Double) {
            return Decimal.valueOf(String.valueOf(raw));
        }
        String s = str(raw);
        if (s == null || s.containsAny('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')) {
            return null; // reject abbreviations such as 12M
        }
        try {
            return Decimal.valueOf(s.replace(',', '').replace(' ', '').replace('$', '').replace('£', '').replace('€', ''));
        } catch (Exception e) {
            return null;
        }
    }

    /** Turns [{name:..., title:..., source:...}] into readable lines with the source in brackets. */
    private static String joinObjects(Object listObj, List<String> keys, String sep) {
        if (!(listObj instanceof List<Object>)) {
            return null;
        }
        List<String> lines = new List<String>();
        for (Object o : (List<Object>) listObj) {
            Map<String, Object> m = asMap(o);
            if (m == null) {
                continue;
            }
            List<String> parts = new List<String>();
            for (String k : keys) {
                if (str(m.get(k)) != null) {
                    parts.add(str(m.get(k)));
                }
            }
            if (parts.isEmpty()) {
                continue;
            }
            String line = String.join(parts, sep);
            if (str(m.get('source')) != null) {
                line += ' (' + str(m.get('source')) + ')';
            }
            lines.add(line);
        }
        return lines.isEmpty() ? null : String.join(lines, NL);
    }

    private static void putText(Lead upd, List<String> changed, String field, String value) {
        if (String.isNotBlank(value)) {
            upd.put(field, value.left(32000));
            changed.add(field);
        }
    }

    private static String describe(Lead l, Map<String, Object> parsed, List<String> changed) {
        List<String> parts = new List<String>();
        if (parsed.get('company_found') == false) {
            parts.add('Could not confirm ' + l.Company + ' on its website, so no company data was saved.');
        } else {
            parts.add(changed.isEmpty() ? 'Nothing new found for ' + l.Name + '.'
                : 'Updated ' + l.Name + ': ' + String.join(changed, ', ') + '.');
        }
        if (str(parsed.get('notes')) != null) {
            parts.add(str(parsed.get('notes')));
        }
        return String.join(parts, ' ');
    }

    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<String, Object> ? (Map<String, Object>) o : null;
    }

    private static String str(Object o) {
        if (o == null) {
            return null;
        }
        String s = String.valueOf(o).trim();
        return String.isBlank(s) || s == 'null' ? null : s;
    }

    private static void log(String message) {
        System.debug(LoggingLevel.INFO, TAG + message);
    }
}