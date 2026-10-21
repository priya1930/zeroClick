/**
 * Class Name      : OAuthTokenService
 * Author          : Yamini Sharma
 * Created Date    : Feb 6, 2026
 * Last Modified On: Feb 6, 2026
 * Description     : This class implements for......
 */

public with sharing class OAuthTokenService {

    public class TokenResponse {
        public String accessToken;
        public String refreshToken;
        public DateTime issuedAt;
    }

    /**
     * Refresh token (NO DML here)
     */
    public static TokenResponse refreshAccessToken(String provider) {
        
        System.debug(' Debug OAuthTokenService1:::: '+ provider);

        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        System.debug(' Debug OAuthTokenService2:::: '+ cs);

        if (cs == null || String.isBlank(cs.Refresh_Token__c)) {
            throw new CalloutException(  'No refresh token available for ' + provider  );
        }

        OAuthProviderConfig.Provider cfg = OAuthProviderConfig.get(provider);
        System.debug(' Debug OAuthTokenService3:::: '+ cfg);

        HttpRequest req = new HttpRequest();
        req.setEndpoint(cfg.tokenUrl);
        req.setMethod('POST');
        req.setHeader('Content-Type', 'application/x-www-form-urlencoded' );

        String body =
            'grant_type=refresh_token' +
            '&client_id=' + EncodingUtil.urlEncode(cfg.clientId, 'UTF-8') +
            '&client_secret=' + EncodingUtil.urlEncode(cfg.clientSecret, 'UTF-8') +
            '&refresh_token=' + EncodingUtil.urlEncode(cs.Refresh_Token__c, 'UTF-8');

        req.setBody(body);
        System.debug(' Debug OAuthTokenService4:::: '+ body);

        HttpResponse res = new Http().send(req);			
        System.debug(' Debug OAuthTokenService5:::: '+ res);
		
        if (res.getStatusCode() != 200) {
            throw new CalloutException( 'Refresh token failed: ' + res.getBody() );
        }

        Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());

        TokenResponse response = new TokenResponse();
        response.accessToken = (String) result.get('access_token');
        response.refreshToken = cs.Refresh_Token__c;
        response.issuedAt = System.now();

        System.debug('Debug OAuthTokenService6:::: '+ response);
        return response;
    }

    /**
     * Persist token AFTER callouts complete
     */
    public static void saveAccessToken( String provider, String accessToken) {

        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        System.debug('Debug OAuthTokenService7:::: '+ cs);

        cs.Access_Token__c = accessToken;			   
        System.debug(' Debug OAuthTokenService8:::: '+ cs.Access_Token__c);
        cs.Last_Connected_At__c = System.now();			
        System.debug(' Debug OAuthTokenService9:::: '+  cs.Last_Connected_At__c);

        upsert cs;
    }

    /**
     * Return stored token only
     */
    public static String getValidAccessToken(String provider) {
		System.debug('Debug OAuthTokenService10::::provider  :  : 83::'+  provider);
        Integration_Status__c cs =Integration_Status__c.getInstance(provider);
			System.debug(' Debug OAuthTokenService11:::: '+  cs);
        if (cs == null || String.isBlank(cs.Access_Token__c)) {
            throw new CalloutException( 'CRM not connected: ' + provider );
        }   System.debug(' Debug OAuthTokenService12:::: '+  cs.Access_Token__c);
        return cs.Access_Token__c;
    }
}