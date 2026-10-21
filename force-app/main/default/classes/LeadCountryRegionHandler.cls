public class LeadCountryRegionHandler {

    public static void updateRegion(List<Lead> newLeads, Map<Id, Lead> oldMap ) {
        for (Lead leadRecord : newLeads) {

            if (String.isBlank(leadRecord.Country_Name__c)) {
                continue;
            }

            if (oldMap != null && leadRecord.Id != null &&  leadRecord.Country_Name__c == oldMap.get(leadRecord.Id).Country_Name__c) {
                continue;
            }

            if (GlobalConstants.COUNTRY_REGION_MAP.containsKey(leadRecord.Country_Name__c)) {
                leadRecord.Region__c = GlobalConstants.COUNTRY_REGION_MAP.get(leadRecord.Country_Name__c);
            }
        }
    }

    @AuraEnabled(cacheable=true)
    public static Map<String, Object> getCountriesWithStates() {

        Http http = new Http();
        HttpRequest req = new HttpRequest();

        // ✅ Your API endpoint
        req.setEndpoint('https://countriesnow.space/api/v0.1/countries/states');
        req.setMethod('GET');
        req.setTimeout(60000);

        HttpResponse res = http.send(req);

        if (res.getStatusCode() != 200) {
            throw new AuraHandledException('Countries API failed: ' + res.getStatus() );
        }
        System.debug(' JSON.deserializeUntyped(res.getBody());  ::  '+  JSON.deserializeUntyped(res.getBody()));
        // ✅ Return object (NOT STRING)
        return (Map<String, Object>)JSON.deserializeUntyped(res.getBody());
    }
}