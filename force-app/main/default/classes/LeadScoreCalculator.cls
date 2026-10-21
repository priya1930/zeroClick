/**
 * Deterministic lead score (0-100), applying the same rules as the Lead_Scoring_Engine prompt template.
 *
 * Every component is a plain field check, so it is computed here instead of trusting the LLM's
 * arithmetic (the model was adding invented "engagement bonuses" and producing scores up to 110).
 * Only data_validation needs judgement: it comes from the model's response, snapped to 0/1/3/5.
 *
 *   Firmographic fit (40) = revenue 15 + headcount 12 + funding health 10 + growth 3
 *   Product & intent (35) = product interest 15 + technology 10 + industry 10
 *   Contact quality  (25) = completeness 12 + source recency 8 + data validation 5
 *   Tiers: Hot 75-100, Warm 50-74, Cold 25-49, Disqualified 0-24
 */
public with sharing class LeadScoreCalculator {

    public static final List<String> FIELDS = new List<String>{
        'AnnualRevenue', 'NumberOfEmployees', 'Workforce_Size__c', 'Funding_Amount__c', 'Funding__c',
        'Funding_Date__c', 'ProductInterest__c', 'Technology__c', 'Industry', 'Phone', 'Email', 'Website',
        'LinkedIn_URL__c', 'LeadSource', 'CreatedDate'
    };

    private static final Set<String> CROSS_INDUSTRY_CLOUDS = new Set<String>{
        'Sales Cloud', 'Service Cloud', 'Marketing Cloud', 'Data Cloud', 'Experience Cloud', 'Revenue Cloud', 'Commerce Cloud'
    };
    private static final Map<String, Set<String>> INDUSTRY_CLOUDS = new Map<String, Set<String>>{
        'Health Cloud' => new Set<String>{ 'Healthcare', 'Biotechnology' },
        'Financial Cloud' => new Set<String>{ 'Finance', 'Banking' },
        'Insurance Cloud' => new Set<String>{ 'Insurance' },
        'Education Cloud' => new Set<String>{ 'Education' },
        'Consumer Goods Cloud' => new Set<String>{ 'Retail', 'Food & Beverage', 'Apparel' }
    };
    private static final Set<String> PREFERRED_TECH = new Set<String>{
        'Cloud Computing', 'Big Data Analytics', 'Artificial Intelligence (AI)', 'Automation Technology',
        'E-commerce Technology', 'Financial Technology (FinTech)', 'Cybersecurity', 'Internet of Things (IoT)',
        'Educational Technology (EdTech)', 'Telemedicine'
    };
    private static final Set<String> PRIMARY_INDUSTRIES = new Set<String>{ 'Technology', 'Finance', 'Banking', 'Healthcare' };
    private static final Set<String> SECONDARY_INDUSTRIES = new Set<String>{
        'Insurance', 'Biotechnology', 'Telecommunications', 'Retail', 'Education', 'Consulting', 'Media', 'Communications'
    };
    private static final Set<String> REFERRAL_SOURCES = new Set<String>{ 'Employee Referral', 'External Referral', 'Partner', 'Word of mouth' };
    private static final Set<String> EVENT_SOURCES = new Set<String>{ 'Trade Show', 'Seminar - Internal', 'Seminar - Partner' };
    private static final Set<String> INBOUND_SOURCES = new Set<String>{ 'Web', 'Advertisement', 'Public Relations' };

    public class Result {
        public Integer score = 0;
        public String tier;
        /** category key -> component key -> points (same keys as the template's score_breakdown). */
        public Map<String, Map<String, Integer>> components = new Map<String, Map<String, Integer>>();
        public Map<String, Integer> categoryScores = new Map<String, Integer>();
    }

    /**
     * @param l               Lead with FIELDS queried
     * @param dataValidation  the model's data_validation (0-5); null = not provided (counts as 3)
     * @param today           date used for lead age and funding recency
     */
    public static Result calculate(Lead l, Object dataValidation, Date today) {
        Result r = new Result();

        Map<String, Integer> firm = new Map<String, Integer>{
            'revenue_alignment' => revenue(l.AnnualRevenue),
            'headcount_scale' => headcount(l.NumberOfEmployees != null ? (Decimal) l.NumberOfEmployees : l.Workforce_Size__c),
            'funding_health' => fundingHealth(l.Funding__c, l.Funding_Amount__c, l.AnnualRevenue),
            'growth_velocity' => growth(l.Funding_Date__c, today)
        };
        Map<String, Integer> intent = new Map<String, Integer>{
            'product_interest' => productInterest(l.ProductInterest__c, l.Industry),
            'technology_stack' => technology(l.Technology__c),
            'industry_fit' => industry(l.Industry)
        };
        Date created = l.CreatedDate == null ? today : l.CreatedDate.date();
        Map<String, Integer> contact = new Map<String, Integer>{
            'info_completeness' => completeness(l),
            'source_recency' => recency(l.LeadSource, created.daysBetween(today)),
            'data_validation' => snapValidation(dataValidation)
        };

        r.components.put('firmographic_fit', firm);
        r.components.put('product_intent_fit', intent);
        r.components.put('contact_quality', contact);
        for (String cat : r.components.keySet()) {
            Integer sum = 0;
            for (Integer v : r.components.get(cat).values()) {
                sum += v;
            }
            r.categoryScores.put(cat, sum);
            r.score += sum;
        }
        r.tier = tierFor(r.score);
        return r;
    }

    public static String tierFor(Integer score) {
        if (score >= 75) {
            return 'Hot';
        }
        if (score >= 50) {
            return 'Warm';
        }
        if (score >= 25) {
            return 'Cold';
        }
        return 'Disqualified';
    }

    @TestVisible
    private static Integer revenue(Decimal v) {
        if (v == null || v <= 0) {
            return 4;
        }
        return v >= 50000000 ? 15 : v >= 10000000 ? 12 : v >= 1000000 ? 8 : 4;
    }

    @TestVisible
    private static Integer headcount(Decimal v) {
        if (v == null || v <= 0) {
            return 4;
        }
        return v >= 200 ? 12 : v >= 100 ? 10 : v >= 50 ? 7 : v >= 10 ? 4 : 2;
    }

    @TestVisible
    private static Integer fundingHealth(String stage, Decimal funding, Decimal revenue) {
        String s = stage == null ? '' : stage.toLowerCase();
        Boolean lateStage = Pattern.compile('series\\s*[b-z]\\b|private equity|\\bipo\\b|\\bpublic\\b').matcher(s).find();
        Boolean seriesA = Pattern.compile('series\\s*a\\b').matcher(s).find();
        Decimal f = funding == null ? 0 : funding;
        Decimal rev = revenue == null ? 0 : revenue;
        if (lateStage || f >= 20000000 || rev >= 20000000) {
            return 10;
        }
        if (seriesA || f >= 5000000 || rev >= 5000000) {
            return 7;
        }
        return 4;
    }

    @TestVisible
    private static Integer growth(Date fundingDate, Date today) {
        if (fundingDate == null) {
            return 0;
        }
        return fundingDate.daysBetween(today) <= 365 ? 3 : 1;
    }

    @TestVisible
    private static Integer productInterest(String product, String industryValue) {
        if (String.isBlank(product)) {
            return 4;
        }
        if (CROSS_INDUSTRY_CLOUDS.contains(product)) {
            return 15;
        }
        if (INDUSTRY_CLOUDS.containsKey(product)) {
            return INDUSTRY_CLOUDS.get(product).contains(industryValue) ? 15 : 8;
        }
        return 8; // Python, .Net or any other value
    }

    @TestVisible
    private static Integer technology(String techs) {
        if (String.isBlank(techs)) {
            return 4;
        }
        for (String t : techs.split(';')) {
            if (PREFERRED_TECH.contains(t.trim())) {
                return 10;
            }
        }
        return 7;
    }

    @TestVisible
    private static Integer industry(String value) {
        if (String.isBlank(value)) {
            return 2;
        }
        return PRIMARY_INDUSTRIES.contains(value) ? 10 : SECONDARY_INDUSTRIES.contains(value) ? 7 : 4;
    }

    @TestVisible
    private static Integer completeness(Lead l) {
        Boolean phone = String.isNotBlank(l.Phone);
        Boolean email = String.isNotBlank(l.Email);
        Boolean web = String.isNotBlank(l.Website);
        Boolean linkedIn = String.isNotBlank(l.LinkedIn_URL__c);
        if (phone && email && web && linkedIn) {
            return 12;
        }
        if (phone && email && web) {
            return 10;
        }
        if (phone && email) {
            return 7;
        }
        return phone || email ? 4 : 1;
    }

    @TestVisible
    private static Integer recency(String source, Integer ageDays) {
        if (ageDays > 60) {
            return 0;
        }
        Boolean referral = REFERRAL_SOURCES.contains(source);
        Boolean eventOrInbound = EVENT_SOURCES.contains(source) || INBOUND_SOURCES.contains(source);
        if (referral && ageDays <= 14) {
            return 8;
        }
        if ((eventOrInbound && ageDays <= 14) || (referral && ageDays <= 30)) {
            return 6;
        }
        if (referral || eventOrInbound) {
            return 4;
        }
        return 2; // Other or unknown source
    }

    @TestVisible
    private static Integer snapValidation(Object raw) {
        if (raw == null) {
            return 3;
        }
        Decimal v;
        try {
            v = Decimal.valueOf(String.valueOf(raw));
        } catch (Exception e) {
            return 3;
        }
        return v >= 5 ? 5 : v >= 3 ? 3 : v >= 1 ? 1 : 0;
    }
}