@RestResource(urlMapping='/oauth/callback/*')
global with sharing class GenericOAuthCallback {

    @HttpGet
    global static void handleCallback() {
        System.debug('Zoho handleCallback:::');
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;

        String provider = req.requestURI.substringAfterLast('/');
        String code = req.params.get('code');
        System.debug('Zoho provider and code:::'+provider+'  '+code+' '+ res);

        if (String.isBlank(code)) {
            res.statusCode = 400;
            return;
        }

        OAuthProviderConfig.Provider cfg =
            OAuthProviderConfig.get(provider);
        System.debug('Before exchangeToken:::');
        exchangeToken(cfg, code, provider);
        System.debug('After exchangeToken:::');
        
        //System.enqueueJob(new CrmMetadataSyncQueueable(provider));

        res.statusCode = 200;
        res.addHeader('Content-Type', 'text/html');
        res.responseBody = Blob.valueOf(
            '<script>' +
            'window.opener.postMessage({provider:"' + provider + '",status:"connected"}, "*");' +
            'window.close();' +
            '</script>'
        );
    }

    private static void exchangeToken(
        OAuthProviderConfig.Provider cfg,
        String code,
        String provider
    ) {
        // Prepare the HTTP request to exchange the auth code for access token
        HttpRequest req = new HttpRequest();
        req.setEndpoint(cfg.tokenUrl);
        req.setMethod('POST');
        req.setHeader('Content-Type', 'application/x-www-form-urlencoded');

        // Include redirect_uri as some CRMs require it
        String redirectUri = System.Label.Integration_App_Settings + cfg.redirectPath;

        req.setBody(
            'grant_type=authorization_code' +
            '&client_id=' + EncodingUtil.urlEncode(cfg.clientId, 'UTF-8') +
            '&client_secret=' + EncodingUtil.urlEncode(cfg.clientSecret, 'UTF-8') +
            '&code=' + EncodingUtil.urlEncode(code, 'UTF-8') +
            '&redirect_uri=' + EncodingUtil.urlEncode(redirectUri, 'UTF-8')
        );

        // Send the request
        Http http = new Http();
        HttpResponse res = http.send(req);
        System.debug('Zoho exchangeToken response:::'+res);

        if (res.getStatusCode() != 200) {
            throw new CalloutException('Token exchange failed for ' + provider + ': ' + res.getBody());
        }

        // Parse JSON response
        Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        String accessToken = (String) result.get('access_token');
        String refreshToken = (String) result.get('refresh_token');

        if (String.isBlank(accessToken)) {
                throw new CalloutException(
                'No access token returned: ' + result
            );
        }

        // if (String.isBlank(refreshToken)) {
        //         throw new CalloutException(
        //         'No refresh token returned: ' + result
        //     );
        // }    

        // Get or create custom setting record
        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        if (cs == null) {
            cs = new Integration_Status__c();
            cs.Name = provider;
            cs.Provider__c = provider;
        }

        // Update connection info
        cs.Is_Connected__c = true;
        cs.Last_Connected_At__c = System.now();
        cs.Access_Token__c = accessToken;
        cs.Refresh_Token__c = refreshToken;
        upsert cs;
    }
}