public class LeadCalloutUtility {

    @AuraEnabled
    public static void sendLeadToAPI(Id leadId) {
        if (leadId == null) return;

        // Query Lead
        Lead ld = [
            SELECT Id, FirstName, LastName, Company, Email, Phone,
                   Primary__c, ProductInterest__c, Funding__c, LeadScore__c,Next__c,
                   Department__c, Funding_Stage__c, Funding_Amount__c,LeadSource,NumberOfEmployees,Missing_Parameters__c,Conversion_Strategy__c,
                   Technology__c, Workforce_Size__c, Tags__c,AnnualRevenue,Funding_Date__c,Industry,Region__c,Country_Name__c,
                   Lead_Category__c
            FROM Lead
            WHERE Id = :leadId
            LIMIT 1
        ];

        // Initialize request wrapper
        LeadRequestWrapper req = new LeadRequestWrapper();

        // Standard fields
        req.Id = ld.Id;
        req.FirstName = ld.FirstName;
        req.LastName = ld.LastName;
        req.Company = ld.Company;
        req.Email = ld.Email;
        req.Phone = ld.Phone;

        // Custom fields
        // req.Primary = ld.Primary__c;
        req.AnnualRevenue = ld.AnnualRevenue;
        req.ProductInterest = ld.ProductInterest__c;
        req.Industry = ld.Industry;
        req.Region = ld.Region__c;
        req.LeadSource = ld.LeadSource;
        req.NumberOfEmployees = ld.NumberOfEmployees;
        // req.CountryName = ld.Country_Name__c;
        req.Funding_Date = ld.Funding_Date__c;
        req.Funding = ld.Funding__c;
        req.LeadScore = ld.LeadScore__c;
        req.Department = ld.Department__c;
        req.Funding_Stage = ld.Funding_Stage__c;
        req.Funding_Amount = ld.Funding_Amount__c;
        req.Technology = ld.Technology__c;
        req.Workforce_Size = ld.Workforce_Size__c != null ? String.valueOf(ld.Workforce_Size__c) : null;
        req.Tags = ld.Tags__c;
        req.Lead_Category = ld.Lead_Category__c;

        // Serialize to JSON
        String jsonToSend = JSON.serialize(req);
        LeadRequestWrapper data = (LeadRequestWrapper) JSON.deserialize(jsonToSend, LeadRequestWrapper.class);
        System.debug('LeadRequestWrapper :::: 53' + data);
        System.debug('💾 FINAL JSON SENT ---> ' + jsonToSend);

        // HTTP Callout
        Http h = new Http();
        HttpRequest hr = new HttpRequest();
        hr.setEndpoint('https://zeroclick-llm-780011615101.europe-west4.run.app/score-batch');
        hr.setMethod('POST');
        hr.setHeader('Content-Type', 'application/json');
        hr.setBody(jsonToSend);
        hr.setTimeout(120000); 

        try {
            HttpResponse res = h.send(hr);
            System.debug('📥 RESPONSE ---> ' + res.getBody());

            if(res.getStatusCode() == 200){

                LeadResponseWrapper responseObj = (LeadResponseWrapper) JSON.deserialize(res.getBody(), LeadResponseWrapper.class);
                
                String nextStepsString;
                if (responseObj.next_steps != null && !responseObj.next_steps.isEmpty()) {
                    nextStepsString = String.join(responseObj.next_steps, '\n');
                } else {
                    nextStepsString = null;
                }

                Lead upd = new Lead(
                    Id = ld.Id,
                    LeadScore__c = responseObj.score,
                    Lead_Category__c = responseObj.tier,
                    Description = responseObj.reason,
                    Conversion_Strategy__c = responseObj.conversion_strategy,
                    Next__c = nextStepsString
                );
                system.debug('upd::::82'+ upd);
                System.debug('responseObj::::85'+ responseObj);
                update upd;
            } else {
                System.debug('❌ Callout failed with status: ' + res.getStatus());
            }
        } catch(Exception e) {
            System.debug('❌ Exception during HTTP callout: ' + e.getMessage());
        }
    }

    // REQUEST WRAPPER
    public class LeadRequestWrapper {
        public Id Id;
        public String FirstName;
        public String LastName;
        public String Company;
        public String Email;
        public String Phone;

        public String Primary;
        public String ProductInterest;
        public String Funding;
        public Decimal LeadScore;
        public String LeadSource;
        public Decimal AnnualRevenue;
        public Integer NumberOfEmployees;
        public String Region;
        public String Industry;
        public Date Funding_Date;
        public String Company_City;
        public String Department;
        public String Funding_Stage;
        public Decimal Funding_Amount;
        public String Technology;
        public String Workforce_Size;
        public String Tags;
        public String Lead_Category;
    }

    // RESPONSE WRAPPER
    public class LeadResponseWrapper {
        public Decimal score;
        public String tier;
        public String reason;
        public String conversion_strategy;
        public List<String> next_steps;

    }
}
/*public with sharing class LeadCalloutUtility {

    // Main method to call the API and return the response
    @AuraEnabled
    public static String sendLeadForScoring() {
        try {
            string leadJsonBody = '{ "Id": "00QAe00000LpN06MAF", "LastName": "DashBoard", "FirstName": "Zero Click", "Salutation": "Mr.", "Name": "Zero Click DashBoard", "Title": null, "Company": "SAAS AI", "Street": null, "City": null, "State": null, "PostalCode": null, "Country": "Hungary", "Latitude": null, "Longitude": null, "GeocodeAccuracy": null, "Address": { "city": null, "country": "Hungary", "geocodeAccuracy": null, "latitude": null, "longitude": null, "postalCode": null, "state": null, "street": null }, "Phone": "1234567890", "MobilePhone": null, "Fax": null, "Email": "zeroclick@yahoo.in", "Website": null, "PhotoUrl": "/services/images/photo/00QAe00000LpN06MAF", "Description": null, "LeadSource": "Employee Referral", "Status": "Open", "Industry": "InformationTechnology", "Rating": "3", "AnnualRevenue": null, "NumberOfEmployees": null, "CreatedDate": "2025-09-30T08:56:20.000+0000", "CreatedById": "005gD000000GAQ1QAO", "LastModifiedDate": "2025-10-01T13:04:39.000+0000", "LastModifiedById": "005gD000000GAQ1QAO", "SystemModstamp": "2025-10-01T13:04:39.000+0000", "LastActivityDate": null, "Primary__c": null, "ProductInterest__c": null, "Region__c": null, "Company_City__c": null, "Country__c": null, "IsEmailSend__c": false, "LinkedIn_URL__c": null, "NumberofLocations__c": null, "State__c": null, "Street__c": null, "Zip_Code__c": null, "Instagram__c": null, "Type__c": null, "LeadScore__c": "", "Technology__c": "salesforce", "Workforce_Size__c": "1000", "Funding__c": null, "Funding_Date__c": null, "Tags__c": null, "Department__c": null, "Funding_Stage__c": "completed", "Funding_Amount__c": "30847239", "Lead_Category__c": null }';
            Http http = new Http();
            HttpRequest req = new HttpRequest();

            // Endpoint (Direct URL)
            req.setEndpoint('https://purshottamcodm--lead-scorer-v1-score-lead.modal.run');
            req.setMethod('POST');

            // Required headers
            req.setHeader('Content-Type', 'application/json');
            req.setHeader('Accept', 'application/json');

            // JSON body you will pass from Apex / LWC
            req.setBody(leadJsonBody);
            req.setTimeout(120000); // Salesforce max callout timeout

            HttpResponse res = http.send(req);

            System.debug('API Response: ' + res.getBody());

            return res.getBody();

        } catch (Exception e) {
            System.debug('Error in lead score callout: ' + e.getMessage());
            return 'Error: ' + e.getMessage();
        }
    }
}
*/