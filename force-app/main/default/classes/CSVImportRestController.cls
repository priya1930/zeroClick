@RestResource(urlMapping='/csv-import/*')
global with sharing class CSVImportRestController {
    global class ImportRequest {
        public String csvBody;
    }

    global class ImportResponse {
        public String jobId;

        global ImportResponse(Id batchJobId) {
            jobId = String.valueOf(batchJobId);
        }
    }

    global class PermissionResponse {
        // The React CSV Import page reads this key (WorkspacePages.tsx: response.canImport).
        public Boolean canImport;

        global PermissionResponse(Boolean hasPermission) {
            canImport = hasPermission;
        }
    }

    global class BatchJobResponse {
        public String jobId;
        public String status;
        public Integer processed;
        public Integer total;
        public Integer errors;
        public String createdByName;
        public Datetime createdDate;
        public Datetime completedDate;

        global BatchJobResponse(AsyncApexJob job) {
            jobId = String.valueOf(job.Id);
            status = job.Status;
            processed = job.JobItemsProcessed;
            total = job.TotalJobItems;
            errors = job.NumberOfErrors;
            createdByName = job.CreatedBy == null ? null : job.CreatedBy.Name;
            createdDate = job.CreatedDate;
            completedDate = job.CompletedDate;
        }
    }

    @HttpGet
    global static void get() {
        String route = getRoute();
        if (route == 'permission') {
            respond(200, new PermissionResponse(CSVImportController.userCanImport()));
            return;
        }
        if (!CSVImportController.userCanImport()) {
            respond(403, new Map<String, String>{
                'message' => 'You don\'t have permission to upload lead data. Please contact your manager.'
            });
            return;
        }

        try {
            if (route == 'jobs') {
                List<BatchJobResponse> responseJobs = new List<BatchJobResponse>();
                for (AsyncApexJob job : CSVImportController.getApexJobData()) {
                    if (responseJobs.size() == 50) break;
                    responseJobs.add(new BatchJobResponse(job));
                }
                respond(200, responseJobs);
                return;
            }

            if (route.startsWith('jobs/')) {
                Id requestedJobId;
                try {
                    requestedJobId = Id.valueOf(route.substringAfter('jobs/'));
                } catch (Exception invalidId) {
                    respond(400, new Map<String, String>{ 'message' => 'A valid batch job ID is required.' });
                    return;
                }

                Boolean isCsvLeadJob = false;
                for (AsyncApexJob job : CSVImportController.getApexJobData()) {
                    if (job.Id == requestedJobId) {
                        isCsvLeadJob = true;
                        break;
                    }
                }
                if (!isCsvLeadJob) {
                    respond(404, new Map<String, String>{ 'message' => 'CSV import job was not found.' });
                    return;
                }

                respond(200, new BatchJobResponse(CSVImportController.getBatchStatus(requestedJobId)));
                return;
            }

            respond(404, new Map<String, String>{ 'message' => 'CSV import endpoint was not found.' });
        } catch (Exception ex) {
            respond(500, new Map<String, String>{ 'message' => 'Unable to load CSV import job information.' });
        }
    }

    @HttpPost
    global static void post() {
        if (!CSVImportController.userCanImport()) {
            respond(403, new Map<String, String>{
                'message' => 'You don\'t have permission to upload lead data. Please contact your manager.'
            });
            return;
        }
        if (getRoute() != '') {
            respond(404, new Map<String, String>{ 'message' => 'CSV import endpoint was not found.' });
            return;
        }

        ImportRequest requestBody;
        try {
            requestBody = (ImportRequest) JSON.deserialize(
                RestContext.request.requestBody.toString(),
                ImportRequest.class
            );
        } catch (Exception invalidRequest) {
            respond(400, new Map<String, String>{ 'message' => 'The CSV import request must contain valid JSON.' });
            return;
        }

        try {
            Id batchJobId = CSVImportController.importCSV(requestBody == null ? null : requestBody.csvBody);
            respond(200, new ImportResponse(batchJobId));
        } catch (AuraHandledException ex) {
            String message = ex.getMessage();
            Integer statusCode = message != null && message.startsWith('Data import failed:') ? 500 : 400;
            respond(statusCode, new Map<String, String>{ 'message' => message });
        } catch (Exception ex) {
            respond(500, new Map<String, String>{ 'message' => 'CSV import failed. Please try again.' });
        }
    }

    private static String getRoute() {
        String requestUri = RestContext.request == null ? '' : RestContext.request.requestURI;
        String marker = '/csv-import';
        Integer markerIndex = requestUri.indexOf(marker);
        if (markerIndex < 0) return '';
        String route = requestUri.substring(markerIndex + marker.length());
        return route.startsWith('/') ? route.substring(1) : route;
    }

    private static void respond(Integer statusCode, Object payload) {
        if (RestContext.response == null) RestContext.response = new RestResponse();
        RestContext.response.statusCode = statusCode;
        RestContext.response.addHeader('Content-Type', 'application/json; charset=UTF-8');
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(payload));
    }
}
