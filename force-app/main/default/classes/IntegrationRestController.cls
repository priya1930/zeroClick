@RestResource(urlMapping='/react/integrations/*')
global with sharing class IntegrationRestController {

    @HttpGet
    global static void get() {
        String route = getRoute();
        Map<String, String> params = RestContext.request.params;

        try {
            if (route == 'apps') {
                respond(200, ZeroClickIntegrationsHandler.getEnabledIntegrations());
                return;
            }
            if (route == 'auth-url') {
                respond(200, new Map<String, String>{
                    'url' => ZeroClickIntegrationsHandler.getAuthRedirectUrl(params.get('provider'))
                });
                return;
            }
            if (route == 'objects') {
                respond(200, ZeroClickCrmIntegrationHandler.getAllowedObjects(params.get('provider')));
                return;
            }
            if (route == 'sf-fields') {
                respond(200, ZeroClickCrmIntegrationHandler.getSalesforceFieldsWithTypes(params.get('object')));
                return;
            }
            if (route == 'crm-fields') {
                respond(200, ZeroClickCrmIntegrationHandler.getCrmFieldsWithTypes(params.get('provider'), params.get('object')));
                return;
            }
            if (route == 'mappings') {
                respond(200, ZeroClickCrmIntegrationHandler.getMappings(
                    params.get('provider'), params.get('sfObject'), params.get('crmObject')
                ));
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Integrations route.' });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    @HttpPost
    global static void post() {
        String route = getRoute();

        try {
            Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
                RestContext.request.requestBody.toString()
            );
            String provider = (String) body.get('provider');
            String sfObject = (String) body.get('sfObject');
            String crmObject = (String) body.get('crmObject');

            if (route == 'disconnect') {
                ZeroClickIntegrationsHandler.disconnectIntegration(provider);
                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            if (route == 'mappings') {
                List<ZeroClickCrmIntegrationHandler.MappingWrapper> mappings =
                    new List<ZeroClickCrmIntegrationHandler.MappingWrapper>();
                for (Map<String, String> row : toMappingRows(body.get('mappings'))) {
                    ZeroClickCrmIntegrationHandler.MappingWrapper wrapper =
                        new ZeroClickCrmIntegrationHandler.MappingWrapper();
                    wrapper.sfField = row.get('sfField');
                    wrapper.crmField = row.get('crmField');
                    mappings.add(wrapper);
                }
                ZeroClickCrmIntegrationHandler.saveMappings(provider, sfObject, crmObject, mappings);
                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            if (route == 'mappings/delete') {
                ZeroClickCrmIntegrationHandler.deleteMapping(
                    provider, sfObject, crmObject,
                    (String) body.get('sfField'), (String) body.get('crmField')
                );
                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            if (route == 'predict') {
                respond(200, LLMPredictionService.predictSync(
                    sfObject, crmObject,
                    toMappingRows(body.get('mappings')),
                    (String) body.get('lastSyncResponse')
                ));
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Integrations route.' });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    private static List<Map<String, String>> toMappingRows(Object value) {
        List<Map<String, String>> rows = new List<Map<String, String>>();
        if (value == null) return rows;
        for (Object item : (List<Object>) value) {
            Map<String, Object> source = (Map<String, Object>) item;
            rows.add(new Map<String, String>{
                'sfField' => (String) source.get('sfField'),
                'crmField' => (String) source.get('crmField')
            });
        }
        return rows;
    }

    private static String getRoute() {
        String requestUri = RestContext.request == null ? '' : RestContext.request.requestURI;
        String marker = '/react/integrations';
        Integer markerIndex = requestUri.indexOf(marker);
        if (markerIndex < 0) return '';
        String route = requestUri.substring(markerIndex + marker.length());
        Integer queryIndex = route.indexOf('?');
        if (queryIndex >= 0) route = route.substring(0, queryIndex);
        return route.startsWith('/') ? route.substring(1) : route;
    }

    private static void respond(Integer statusCode, Object payload) {
        if (RestContext.response == null) RestContext.response = new RestResponse();
        RestContext.response.statusCode = statusCode;
        RestContext.response.addHeader('Content-Type', 'application/json; charset=UTF-8');
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(payload));
    }
}
