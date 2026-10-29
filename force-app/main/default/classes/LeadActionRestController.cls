@RestResource(urlMapping='/react/leads/actions/*')
global with sharing class LeadActionRestController {
    @HttpGet
    global static void get() {
        String route = getRoute();

        try {
            if (route == 'access') {
                respond(200, ButtonAccessController.getButtonAccess());
                return;
            }

            List<String> parts = route.split('/');
            if (parts.size() == 2 && parts[0] == 'summary') {
                respond(200, LeadConversionController.getLeadSummary((Id) parts[1]));
                return;
            }
            if (parts.size() == 2 && parts[0] == 'contacts') {
                respond(200, LeadConversionController.getContactsByAccount((Id) parts[1]));
                return;
            }
            if (route == 'accounts') {
                String searchTerm = RestContext.request.params.get('q');
                if (String.isBlank(searchTerm)) {
                    respond(200, new List<Account>());
                    return;
                }

                String searchPattern = '%' + searchTerm.trim() + '%';
                respond(200, [
                    SELECT Id, Name
                    FROM Account
                    WHERE Name LIKE :searchPattern
                    ORDER BY Name
                    LIMIT 10
                ]);
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Lead action route.' });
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

            if (route == 'delete') {
                ButtonAccessController.UserButtonAccessDTO access =
                    ButtonAccessController.getButtonAccess();
                if (!access.canDelete) {
                    respond(403, new Map<String, String>{ 'message' => 'You do not have permission to delete Leads.' });
                    return;
                }

                List<Id> leadIds = new List<Id>();
                for (Object value : (List<Object>) body.get('ids')) {
                    leadIds.add((Id) String.valueOf(value));
                }
                if (leadIds.isEmpty()) {
                    respond(400, new Map<String, String>{ 'message' => 'Select at least one Lead to delete.' });
                    return;
                }

                LeadController.deleteLeads(leadIds);
                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            if (route == 'convert') {
                Id leadId = (Id) String.valueOf(body.get('leadId'));
                Id accountId = body.get('existingAccountId') == null
                    ? null
                    : (Id) String.valueOf(body.get('existingAccountId'));
                Id contactId = body.get('existingContactId') == null
                    ? null
                    : (Id) String.valueOf(body.get('existingContactId'));
                Boolean createOpportunity = body.get('createOpportunity') == null
                    ? false
                    : (Boolean) body.get('createOpportunity');

                Id convertedAccountId = LeadConversionController.convertLead(
                    leadId,
                    (String) body.get('accountOption'),
                    (String) body.get('contactOption'),
                    accountId,
                    contactId,
                    createOpportunity,
                    (String) body.get('opportunityName')
                );
                respond(200, new Map<String, String>{ 'accountId' => String.valueOf(convertedAccountId) });
                return;
            }

            if (route == 'export') {
                // String fileName = (String) body.get('fileName');
                // String csvContent = (String) body.get('csvContent');
                // if (String.isBlank(fileName) || !fileName.matches('[A-Za-z0-9_-]+\\.csv')) {
                //     respond(400, new Map<String, String>{ 'message' => 'A valid CSV file name is required.' });
                //     return;
                // }
                String fileName = (String) body.get('fileName');
String csvContent = (String) body.get('csvContent');

if (
    String.isBlank(fileName) ||
    !Pattern.matches('^[A-Za-z0-9_-]+\\.csv$', fileName)
) {
    respond(400, new Map<String, String>{
        'message' => 'A valid CSV file name is required.'
    });
    return;
}
                if (String.isBlank(csvContent)) {
                    respond(400, new Map<String, String>{ 'message' => 'CSV content is required.' });
                    return;
                }

                ContentVersion exportFile = new ContentVersion(
                    Title = fileName.substring(0, fileName.length() - 4),
                    PathOnClient = fileName,
                    VersionData = Blob.valueOf(csvContent),
                    IsMajorVersion = true
                );
                insert exportFile;
                CSVUtils.sendSuccessExportEmail(String.valueOf(exportFile.Id));

                respond(200, new Map<String, Boolean>{ 'success' => true });
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'Unknown Lead action route.' });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    private static String getRoute() {
        String requestUri = RestContext.request == null ? '' : RestContext.request.requestURI;
        String marker = '/react/leads/actions';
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
