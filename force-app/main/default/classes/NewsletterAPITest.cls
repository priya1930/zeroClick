/**
 * Tests for NewsletterAPI (POST /services/apexrest/newsletter), the public endpoint that
 * creates a Newsletter_Subscription__c record.
 *
 * Covers: a new subscription (201), a missing email (400), an already subscribed email (409),
 * and a request body that is not valid JSON (500).
 */
@IsTest
private class NewsletterAPITest {

    private static void setRequest(String body) {
        RestRequest request = new RestRequest();
        request.requestURI = '/services/apexrest/newsletter';
        request.httpMethod = 'POST';
        request.requestBody = Blob.valueOf(body);
        RestContext.request = request;
        RestContext.response = new RestResponse();
    }

    private static String body(String email, String name) {
        return JSON.serialize(new Map<String, String>{ 'email' => email, 'name' => name });
    }

    @IsTest
    static void newEmailIsSubscribed() {
        setRequest(body('reader@newsletter.test', 'Ada Reader'));

        Test.startTest();
        NewsletterAPI.ResponseWrapper result = NewsletterAPI.subscribe();
        Test.stopTest();

        Assert.areEqual(201, RestContext.response.statusCode);
        Assert.isTrue(result.success);
        Assert.areEqual('Subscription successful', result.message);
        Assert.isNotNull(result.recordId, 'The new record ID should be returned');

        Newsletter_Subscription__c saved = [
            SELECT Name, Email__c, Status__c, Subscribed_Date__c
            FROM Newsletter_Subscription__c
            WHERE Id = :result.recordId
        ];
        Assert.areEqual('Ada Reader', saved.Name);
        Assert.areEqual('reader@newsletter.test', saved.Email__c);
        Assert.isTrue(saved.Status__c, 'A new subscription should be active');
        Assert.isNotNull(saved.Subscribed_Date__c, 'The subscribe date should be set');
    }

    @IsTest
    static void subscribingWithoutANameStillWorks() {
        setRequest('{"email": "noname@newsletter.test"}');

        NewsletterAPI.ResponseWrapper result = NewsletterAPI.subscribe();

        Assert.areEqual(201, RestContext.response.statusCode);
        Assert.isTrue(result.success);
        Assert.areEqual(1, [SELECT COUNT() FROM Newsletter_Subscription__c WHERE Email__c = 'noname@newsletter.test']);
    }

    @IsTest
    static void missingEmailReturns400() {
        setRequest(body('   ', 'No Email'));

        NewsletterAPI.ResponseWrapper result = NewsletterAPI.subscribe();

        Assert.areEqual(400, RestContext.response.statusCode);
        Assert.isFalse(result.success);
        Assert.areEqual('Email is required', result.message);
        Assert.isNull(result.recordId);
        Assert.areEqual(0, [SELECT COUNT() FROM Newsletter_Subscription__c], 'Nothing should be saved');
    }

    @IsTest
    static void alreadySubscribedEmailReturns409() {
        insert new Newsletter_Subscription__c(
            Name = 'Existing Reader',
            Email__c = 'existing@newsletter.test',
            Status__c = true,
            Subscribed_Date__c = System.now().addDays(-10)
        );
        setRequest(body('existing@newsletter.test', 'Existing Reader Again'));

        NewsletterAPI.ResponseWrapper result = NewsletterAPI.subscribe();

        Assert.areEqual(409, RestContext.response.statusCode);
        Assert.isFalse(result.success);
        Assert.areEqual('Email already subscribed', result.message);
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Newsletter_Subscription__c WHERE Email__c = 'existing@newsletter.test'],
            'No duplicate subscription should be created'
        );
    }

    @IsTest
    static void invalidJsonReturns500() {
        setRequest('not json');

        NewsletterAPI.ResponseWrapper result = NewsletterAPI.subscribe();

        Assert.areEqual(500, RestContext.response.statusCode);
        Assert.isFalse(result.success);
        Assert.isTrue(String.isNotBlank(result.message), 'The error message should be returned');
        Assert.areEqual(0, [SELECT COUNT() FROM Newsletter_Subscription__c], 'Nothing should be saved');
    }
}
