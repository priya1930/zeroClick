@IsTest
private class LeadWebEnrichmentTest {

    // Test JSON is written with ~ in place of double quotes, then converted.
    private static String dq() {
        return String.fromCharArray(new List<Integer>{ 34 });
    }

    private static String goodJson() {
        String raw = '{~company_found~:true,~fields~:{~Industry~:~technology~,'
            + '~AnnualRevenue~:12000000,~NumberOfEmployees~:120,~Funding__c~:~Series A~,~Funding_Date__c~:~2024-03-01~,'
            + '~Technology__c~:[~Robotics~,~Warehouse robots~,~Cloud Computing~],~Title~:~COO~,'
            + '~LinkedIn_URL__c~:~https://www.linkedin.com/company/acme~,~Company_City__c~:~Leeds~},'
            + '~field_sources~:{~AnnualRevenue~:null,~NumberOfEmployees~:~https://acme.example/about~,~Funding_Date__c~:~https://news.example/a~},'
            + '~company_overview~:~Acme builds warehouse robots.~,'
            + '~key_people~:[{~name~:~John Smith~,~title~:~CEO~,~source~:~https://acme.example/about~}],'
            + '~published_contacts~:[{~type~:~email~,~value~:~sales@acme.example~,~label~:~Sales~,~source~:~https://acme.example/contact~}],'
            + '~recent_news~:[{~date~:~2026-05~,~headline~:~Acme opens Leeds factory~,~source~:~https://news.example/a~}],'
            + '~sources~:[~https://acme.example/about~,~https://news.example/a~],~notes~:~Revenue not published.~}';
        return raw.replace('~', dq());
    }

    private static final String GOOD_JSON = goodJson();

    private static final String HOME_HTML = homeHtml();

    private static String homeHtml() {
        String raw = '<html><head><title>Acme Robotics</title>'
            + '<script>var x = 1;</script></head><body><p>Acme builds warehouse robots.</p>'
            + '<a href=~/about~>About us</a><a href=~https://acme.example/contact~>Contact</a>'
            + '<a href=~https://other.example/x~>Blog</a></body></html>';
        return raw.replace('~', dq());
    }

    /** Serves the same small HTML page for every request, with a chosen HTTP status. */
    private class SiteMock implements HttpCalloutMock {
        Integer status;
        SiteMock(Integer status) {
            this.status = status;
        }
        public HttpResponse respond(HttpRequest req) {
            HttpResponse res = new HttpResponse();
            res.setStatusCode(status);
            res.setHeader('Content-Type', 'text/html');
            res.setBody(status == 200 ? HOME_HTML : 'Not found');
            return res;
        }
    }

    // Scoring fields are pre-filled so saving does not trigger the scoring flow in tests.
    private static Lead newLead() {
        Lead l = new Lead(FirstName = 'Jane', LastName = 'Doe', Company = 'Acme Robotics',
            Website = 'https://acme.example', Industry = 'Other', AnnualRevenue = 1, NumberOfEmployees = 1,
            Funding_Amount__c = 1, Technology__c = 'Robotics', Phone = '123');
        insert l;
        return l;
    }

    private static List<LeadWebEnrichmentAction.Result> run(Id leadId, Boolean overwrite, Boolean force) {
        LeadWebEnrichmentAction.Request r = new LeadWebEnrichmentAction.Request();
        r.leadId = leadId;
        r.overwrite = overwrite;
        r.force = force;
        return LeadWebEnrichmentAction.enrich(new List<LeadWebEnrichmentAction.Request>{ r });
    }

    @IsTest
    static void enrichesLeadFromCompanyWebsite() {
        Lead l = newLead();
        Test.setMock(HttpCalloutMock.class, new SiteMock(200));
        LeadWebEnrichmentAction.mockGeneration = GOOD_JSON;

        Test.startTest();
        List<LeadWebEnrichmentAction.Result> res = run(l.Id, false, false);
        Test.stopTest();

        Lead after = [SELECT Title, Funding__c, Funding_Date__c, LinkedIn_URL__c, Company_City__c, Industry,
                      Company_Overview__c, Key_People__c, Published_Contacts__c, Recent_News__c,
                      Enrichment_Sources__c, Last_Enriched__c FROM Lead WHERE Id = :l.Id];
        Assert.isTrue(res[0].success, res[0].summary);
        Assert.areEqual('COO', after.Title);
        Assert.areEqual('Series A', after.Funding__c);
        Assert.areEqual(Date.newInstance(2024, 3, 1), after.Funding_Date__c);
        Assert.areEqual('Leeds', after.Company_City__c);
        Assert.areEqual('Other', after.Industry, 'Filled fields are kept unless overwrite is on');
        Assert.isTrue(after.Key_People__c.contains('John Smith - CEO'));
        Assert.isTrue(after.Published_Contacts__c.contains('sales@acme.example'));
        Assert.isTrue(after.Recent_News__c.contains('Leeds factory'));
        Assert.isNotNull(after.Last_Enriched__c);
    }

    @IsTest
    static void unreadableWebsiteStillRunsOnOtherFacts() {
        Lead l = newLead();
        Test.setMock(HttpCalloutMock.class, new SiteMock(404));
        LeadWebEnrichmentAction.mockGeneration = GOOD_JSON;

        Test.startTest();
        List<LeadWebEnrichmentAction.Result> res = run(l.Id, false, false);
        Test.stopTest();

        Assert.isTrue(res[0].success, res[0].summary);
        Assert.isNotNull([SELECT Company_Overview__c FROM Lead WHERE Id = :l.Id].Company_Overview__c);
    }

    @IsTest
    static void leadWithoutWebsiteOrEmailMakesNoCallout() {
        Lead l = new Lead(FirstName = 'Jane', LastName = 'NoSite', Company = 'Ghost Ltd', Industry = 'Other',
            AnnualRevenue = 1, NumberOfEmployees = 1, Funding_Amount__c = 1, Technology__c = 'Robotics', Phone = '123');
        insert l;
        LeadWebEnrichmentAction.mockGeneration = GOOD_JSON;

        Test.startTest();
        List<LeadWebEnrichmentAction.Result> res = run(l.Id, false, false);
        Test.stopTest();

        Assert.isTrue(res[0].success, res[0].summary);
        Assert.isTrue(LeadWebEnrichmentAction.gatherResearch(l).contains('Nothing was read'));
    }

    @IsTest
    static void validatesValuesBeforeSaving() {
        Lead existing = new Lead();
        Lead upd = new Lead();
        List<String> changed = LeadWebEnrichmentAction.applyResult(
            existing, upd, LeadWebEnrichmentAction.parse(GOOD_JSON), false);

        Assert.areEqual('Technology', upd.Industry, 'Picklist matched case-insensitively');
        Assert.areEqual('Robotics;Cloud Computing', upd.Technology__c, 'Unknown values are dropped');
        Assert.isNull(upd.AnnualRevenue, 'Numbers without a source are not trusted');
        Assert.areEqual(120, upd.NumberOfEmployees);
        Assert.isTrue(changed.contains('Company_Overview__c'));
    }

    @IsTest
    static void companyNotFoundSavesNoCompanyData() {
        Lead existing = new Lead();
        Lead upd = new Lead();
        String raw = '{~company_found~:false,~fields~:{~Industry~:~Technology~},~company_overview~:~x~}'.replace('~', dq());
        LeadWebEnrichmentAction.applyResult(existing, upd, LeadWebEnrichmentAction.parse(raw), false);

        Assert.isNull(upd.Industry);
        Assert.isNull(upd.get('Company_Overview__c'));
    }

    @IsTest
    static void skipsRecentlyEnrichedLeads() {
        Lead l = newLead();
        l.Last_Enriched__c = System.now();
        update l;

        Test.startTest();
        List<LeadWebEnrichmentAction.Result> res = run(l.Id, false, false);
        Test.stopTest();

        Assert.isTrue(res[0].summary.startsWith('Skipped'));
    }

    @IsTest
    static void helpers() {
        Assert.areEqual('acme.com', WebResearchService.resolveDomain('https://www.acme.com/about', null));
        Assert.areEqual('acme.com', WebResearchService.resolveDomain(null, 'jane@acme.com'));
        Assert.isNull(WebResearchService.resolveDomain(null, 'jane@gmail.com'));

        WebResearchService.WebPage home = new WebResearchService.WebPage();
        home.url = 'https://acme.com';
        home.links.put('About', 'https://acme.com/about');
        home.links.put('Team', 'https://acme.com/team');
        home.links.put('Partner', 'https://partner.com/about');
        List<String> picked = WebResearchService.pickSubpages(home, 'acme.com', 3);
        Assert.areEqual(2, picked.size());
    }
}