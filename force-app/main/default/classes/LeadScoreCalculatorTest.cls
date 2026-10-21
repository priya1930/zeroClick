@IsTest
private class LeadScoreCalculatorTest {

    private static final Date FIXED_DAY = Date.newInstance(2026, 9, 29);

    @IsTest
    static void perfectLeadScoresExactly100() {
        Lead l = new Lead(AnnualRevenue = 5000000000.0, NumberOfEmployees = 70000, Funding__c = 'Series C',
            Funding_Date__c = FIXED_DAY.addDays(-30), ProductInterest__c = 'Health Cloud', Industry = 'Healthcare',
            Technology__c = 'Medical Imaging;Cloud Computing', Phone = '1', Email = 'a@b.com',
            Website = 'https://b.com', LinkedIn_URL__c = 'https://linkedin.com/company/b', LeadSource = 'Partner');
        LeadScoreCalculator.Result r = LeadScoreCalculator.calculate(l, 5, FIXED_DAY);
        Assert.areEqual(100, r.score, 'Maximum is exactly 100 - never 110');
        Assert.areEqual('Hot', r.tier);
        Assert.areEqual(40, r.categoryScores.get('firmographic_fit'));
        Assert.areEqual(35, r.categoryScores.get('product_intent_fit'));
        Assert.areEqual(25, r.categoryScores.get('contact_quality'));
    }

    @IsTest
    static void unknownDataGetsUnknownPoints() {
        LeadScoreCalculator.Result r = LeadScoreCalculator.calculate(new Lead(), null, FIXED_DAY);
        // revenue 4 + headcount 4 + funding 4 + growth 0 + product 4 + tech 4 + industry 2
        // + completeness 1 + recency 2 + validation 3 (not provided)
        Assert.areEqual(28, r.score);
        Assert.areEqual('Cold', r.tier);
        Assert.areEqual(0, r.components.get('firmographic_fit').get('growth_velocity'), 'No funding date means no growth bonus');
    }

    @IsTest
    static void componentRules() {
        Assert.areEqual(12, LeadScoreCalculator.revenue(10000000));
        Assert.areEqual(8, LeadScoreCalculator.revenue(9999999));
        Assert.areEqual(7, LeadScoreCalculator.headcount(50));
        Assert.areEqual(2, LeadScoreCalculator.headcount(5));
        Assert.areEqual(10, LeadScoreCalculator.fundingHealth('Series B', null, null));
        Assert.areEqual(7, LeadScoreCalculator.fundingHealth('Series A', null, null));
        Assert.areEqual(7, LeadScoreCalculator.fundingHealth(null, 6000000, null));
        Assert.areEqual(4, LeadScoreCalculator.fundingHealth('Seed', 100000, 100000));
        Assert.areEqual(1, LeadScoreCalculator.growth(FIXED_DAY.addDays(-400), FIXED_DAY));
        Assert.areEqual(8, LeadScoreCalculator.productInterest('Education Cloud', 'Healthcare'));
        Assert.areEqual(15, LeadScoreCalculator.productInterest('Data Cloud', 'Retail'));
        Assert.areEqual(8, LeadScoreCalculator.productInterest('Python', 'Technology'));
        Assert.areEqual(7, LeadScoreCalculator.technology('Robotics;Medical Imaging'));
        Assert.areEqual(7, LeadScoreCalculator.industry('Insurance'));
        Assert.areEqual(4, LeadScoreCalculator.industry('Shipping'));
        Assert.areEqual(6, LeadScoreCalculator.recency('Web', 3));
        Assert.areEqual(6, LeadScoreCalculator.recency('Partner', 20));
        Assert.areEqual(4, LeadScoreCalculator.recency('Trade Show', 40));
        Assert.areEqual(2, LeadScoreCalculator.recency('Other', 1));
        Assert.areEqual(0, LeadScoreCalculator.recency('Partner', 90));
        Assert.areEqual(3, LeadScoreCalculator.snapValidation(4));
        Assert.areEqual(5, LeadScoreCalculator.snapValidation(18));
        Assert.areEqual(0, LeadScoreCalculator.snapValidation(0));
    }

    @IsTest
    static void tiers() {
        Assert.areEqual('Hot', LeadScoreCalculator.tierFor(75));
        Assert.areEqual('Warm', LeadScoreCalculator.tierFor(74));
        Assert.areEqual('Cold', LeadScoreCalculator.tierFor(25));
        Assert.areEqual('Disqualified', LeadScoreCalculator.tierFor(24));
    }
}