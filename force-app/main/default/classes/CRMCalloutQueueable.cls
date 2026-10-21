/**
 * Class Name      : CRMCalloutQueueable
 * Author          : Yamini Sharma
 * Created Date    : Feb 6, 2026
 * Last Modified On: Feb 6, 2026
 * Description     : This class implements for......
 * LastMOdified by - Chander Kant
 */
public class CRMCalloutQueueable implements Queueable, Database.AllowsCallouts {
    
    private String provider;
    private String crmObject;
    private Map<String, Object> payload;
    private String operation;
    
    private List<IntegrationSyncService.CRMCalloutRequest> requests;
    
    public CRMCalloutQueueable(String provider, String crmObject, Map<String, Object> payload, String operation) {
        this.provider  = provider;
        this.crmObject = crmObject;
        this.payload   = payload;
        this.operation = operation;
    }
    
    public CRMCalloutQueueable(List<IntegrationSyncService.CRMCalloutRequest> requests) {
        this.requests = requests;
    }
    
    
    public void execute(QueueableContext context) {
        try {
                   
                    System.debug('crmObject     : 19'+ crmObject);
                    System.debug('payload     : 19'+ payload);
                    System.debug('operation     : 19'+ operation);
                        
            String accessToken;
            
            try {
                System.debug('reached   :::: 27 ::' + context);
                accessToken = OAuthTokenService.getValidAccessToken(provider);
                System.debug('accessToken   :::: 29 ::' + accessToken);
            } catch (Exception e) {
                OAuthTokenService.TokenResponse tokenRes =  OAuthTokenService.refreshAccessToken(provider);
                System.debug('tokenRes   :::: 32 ::' + tokenRes);
                accessToken = tokenRes.accessToken;
            }
		  System.debug('provider     : 40'+ provider);
            if (provider == 'monday') {
                handleMondayCallout(accessToken);
                return;
            }
            System.debug('provider 45 :: '+ provider);
            OAuth_Provider_Config__mdt cfg = OAuth_Provider_Config__mdt.getInstance(provider);
            System.debug('cfg 48 :: '+ cfg);
            HttpRequest req = new HttpRequest();
            
            String endpoint = cfg.API_Base_URL__c + '/' + transformCrmObject(crmObject);
            
            req.setEndpoint(endpoint);
            req.setMethod(String.isBlank(cfg.HTTP_Method__c) ? 'POST' : cfg.HTTP_Method__c);
            
            req.setHeader('Authorization', cfg.Auth_Header_Prefix__c + ' ' + accessToken);
            
            req.setHeader('Content-Type', 'application/json');
            req.setBody(JSON.serialize(payload));
            
            Http http = new Http();
            HttpResponse res = http.send(req);
            
            if (res.getStatusCode() == 401) {
                System.debug('provider :: 64 '+ provider);
                OAuthTokenService.TokenResponse refreshRes =  OAuthTokenService.refreshAccessToken(provider);
                System.debug('refreshRes :: 66 '+ refreshRes);
                OAuthTokenService.saveAccessToken(provider, refreshRes.accessToken);
                
                req.setHeader('Authorization',cfg.Auth_Header_Prefix__c + ' ' + refreshRes.accessToken);
                
                res = http.send(req);
            }
            
            System.debug('CRM Response: ' + res.getBody());
            
        } catch (Exception e) {
            System.debug('CRM Callout Error: ' + e.getMessage());
        }
    }
    
    private void handleMondayCallout(String token) {
        
        String boardId =
            CrmMetadataSyncService.getMondayBoardId(crmObject, token);
        
        if (operation == 'CREATE') {
            createMondayItem(boardId, token);
            
        } else if (operation == 'UPDATE') {
            updateMondayItem(boardId, token);
        }
    }
    
    private void createMondayItem(String boardId, String token) {
        
        String itemName =
            payload.containsKey('Name')
            ? String.valueOf(payload.get('Name'))
            : 'SF Record';
        
        String columnJson =
            JSON.serialize(buildColumnValues()).replace('"', '\\"');
        
        String query =
            'mutation { create_item (' +
            'board_id: ' + boardId +
            ', item_name: "' + itemName + '"' +
            ', column_values: "' + columnJson + '"' +
            ') { id } }';
        
        sendMondayRequest(query, token);
    }
    
    private void updateMondayItem(String boardId, String token) {
        
        if (!payload.containsKey('mondayItemId')) {
            System.debug('Missing mondayItemId');
            return;
        }
        
        String itemId =
            String.valueOf(payload.get('mondayItemId'));
        
        String columnJson =
            JSON.serialize(buildColumnValues()).replace('"', '\\"');
        
        String query =
            'mutation { change_multiple_column_values (' +
            'item_id: ' + itemId +
            ', board_id: ' + boardId +
            ', column_values: "' + columnJson + '"' +
            ') { id } }';
        
        sendMondayRequest(query, token);
    }
    
    private Map<String, Object> buildColumnValues() {
        
        Map<String, Object> cols =
            new Map<String, Object>();
        
        for (String key : payload.keySet()) {
            
            if (key == 'Name' || key == 'mondayItemId') {
                continue;
            }
            
            cols.put(
                key.toLowerCase(),
                payload.get(key)
            );
        }
        
        return cols;
    }
    
    private void sendMondayRequest(String query, String token) {
        
        OAuth_Provider_Config__mdt cfg = OAuth_Provider_Config__mdt.getInstance('Monday');
        HttpRequest req = new HttpRequest();
        
        req.setEndpoint(cfg.API_Base_URL__c);
        req.setMethod('POST');
        req.setHeader('Authorization', token);
        req.setHeader('Content-Type', 'application/json');
        req.setBody('{"query":"' + query + '"}');
        
        HttpResponse res =
            new Http().send(req);
        
        System.debug('Monday Response: ' + res.getBody());
    }
    
    private String transformCrmObject(String sfObjectName) {
        
        switch on sfObjectName {
            
            when 'Contact' { return 'contacts'; }
            when 'Company' { return 'companies'; }
            when 'Deal'    { return 'deals'; }
            when 'Account' { return 'accounts'; }
            when 'Lead'    { return 'leads'; }
            when 'Task'    { return 'tasks'; }
            
            when else {
                return sfObjectName.toLowerCase() + 's';
            }
        }
    }
}