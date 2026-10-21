@RestResource(urlMapping='/newsletter')
global with sharing class NewsletterAPI {

    global class RequestWrapper {
        public String email;
        public String name;
    }

    global class ResponseWrapper {
        public Boolean success;
        public String message;
        public Id recordId;
    }

    @HttpPost
    global static ResponseWrapper subscribe() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;
        ResponseWrapper response = new ResponseWrapper();

        try {
            RequestWrapper requestBody = 
                (RequestWrapper) JSON.deserialize(
                    req.requestBody.toString(), 
                    RequestWrapper.class
                );

            if (String.isBlank(requestBody.email)) {
                response.success = false;
                response.message = 'Email is required';
                res.statusCode = 400;
                return response;
            }

            // Check for duplicate email
            List<Newsletter_Subscription__c> existing =
                [SELECT Id FROM Newsletter_Subscription__c 
                 WHERE Email__c = :requestBody.email 
                 LIMIT 1];

            if (!existing.isEmpty()) {
                response.success = false;
                response.message = 'Email already subscribed';
                res.statusCode = 409;
                return response;
            }

            Newsletter_Subscription__c subscription = 
                new Newsletter_Subscription__c(
                    Name = requestBody.name,
                    Email__c = requestBody.email,
                    Status__c = true,
                    Subscribed_Date__c = System.now()
                );

            insert subscription;

            response.success = true;
            response.message = 'Subscription successful';
            response.recordId = subscription.Id;
            res.statusCode = 201;

            return response;

        } catch (Exception e) {
            response.success = false;
            response.message = e.getMessage();
            res.statusCode = 500;
            return response;
        }
    }
}