/**
 * Class Name      : OAuthTokenService
 * Author          : Yamini Sharma
 * Created Date    : Feb 6, 2026
 * Description     : The only place ZeroClick reads or writes CRM OAuth tokens.
 *                   Tokens live in the protected custom setting CRM_OAuth_Token__c,
 *                   one row per CRM provider (row name = provider in lowercase).
 *                   Connection status (connected, last connected) stays on Integration_Status__c.
 *                   Never write a token to System.debug or to an error message.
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

        String refreshToken = getRefreshToken(provider);
        if (String.isBlank(refreshToken)) {
            throw new CalloutException('No refresh token available for ' + provider);
        }

        OAuthProviderConfig.Provider cfg = OAuthProviderConfig.get(provider);

        HttpRequest req = new HttpRequest();
        req.setEndpoint(cfg.tokenUrl);
        req.setMethod('POST');
        req.setHeader('Content-Type', 'application/x-www-form-urlencoded');

        req.setBody(
            'grant_type=refresh_token' +
            '&client_id=' + EncodingUtil.urlEncode(cfg.clientId, 'UTF-8') +
            '&client_secret=' + EncodingUtil.urlEncode(cfg.clientSecret, 'UTF-8') +
            '&refresh_token=' + EncodingUtil.urlEncode(refreshToken, 'UTF-8')
        );

        System.debug('OAuthTokenService: refreshing access token for ' + provider);
        HttpResponse res = new Http().send(req);
        System.debug('OAuthTokenService: refresh response status ' + res.getStatusCode());

        if (res.getStatusCode() != 200) {
            throw new CalloutException('Refresh token failed: ' + res.getBody());
        }

        Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());

        TokenResponse response = new TokenResponse();
        response.accessToken = (String) result.get('access_token');
        response.refreshToken = refreshToken;
        response.issuedAt = System.now();
        return response;
    }

    /**
     * Persist a refreshed access token AFTER callouts complete.
     */
    public static void saveAccessToken(String provider, String accessToken) {

        CRM_OAuth_Token__c token = tokenRow(provider);
        setAccessToken(token, accessToken);
        upsert token;

        Integration_Status__c cs = Integration_Status__c.getInstance(provider);
        if (cs != null) {
            cs.Last_Connected_At__c = System.now();
            upsert cs;
        }
    }

    /**
     * Persist both tokens after a CRM is connected (authorization code exchange).
     */
    public static void saveTokens(String provider, String accessToken, String refreshToken) {

        CRM_OAuth_Token__c token = tokenRow(provider);
        setAccessToken(token, accessToken);
        setRefreshToken(token, refreshToken);
        upsert token;
    }

    /**
     * Return stored token only
     */
    public static String getValidAccessToken(String provider) {

        CRM_OAuth_Token__c token = CRM_OAuth_Token__c.getValues(rowName(provider));
        if (token == null || String.isBlank(accessTokenOf(token))) {
            throw new CalloutException('CRM not connected: ' + provider);
        }
        return accessTokenOf(token);
    }

    /**
     * Removes the stored tokens for the provider (used on Disconnect), so nothing can be
     * sent to that CRM until it is connected again.
     */
    public static void deleteTokens(String provider) {
        CRM_OAuth_Token__c token = CRM_OAuth_Token__c.getValues(rowName(provider));
        if (token != null && token.Id != null) {
            delete new CRM_OAuth_Token__c(Id = token.Id);
        }
    }

    private static String getRefreshToken(String provider) {
        CRM_OAuth_Token__c token = CRM_OAuth_Token__c.getValues(rowName(provider));
        return token == null ? null : refreshTokenOf(token);
    }

    // ------------------------------------------------------------------ long tokens
    // Custom setting text fields hold at most 255 characters. Some CRMs (Monday) issue longer
    // access tokens, so a token is split across Access_Token__c .. Access_Token_4__c (1020
    // characters) and Refresh_Token__c .. Refresh_Token_2__c (510). Short tokens stay in the
    // first field exactly as before.

    private static final Integer PART = 255;

    @TestVisible
    private static void setAccessToken(CRM_OAuth_Token__c token, String value) {
        List<String> parts = split(value, 4, 'access');
        token.Access_Token__c = parts[0];
        token.Access_Token_2__c = parts[1];
        token.Access_Token_3__c = parts[2];
        token.Access_Token_4__c = parts[3];
    }

    @TestVisible
    private static void setRefreshToken(CRM_OAuth_Token__c token, String value) {
        List<String> parts = split(value, 2, 'refresh');
        token.Refresh_Token__c = parts[0];
        token.Refresh_Token_2__c = parts[1];
    }

    @TestVisible
    private static String accessTokenOf(CRM_OAuth_Token__c token) {
        return join(new List<String>{
            token.Access_Token__c, token.Access_Token_2__c, token.Access_Token_3__c, token.Access_Token_4__c });
    }

    @TestVisible
    private static String refreshTokenOf(CRM_OAuth_Token__c token) {
        return join(new List<String>{ token.Refresh_Token__c, token.Refresh_Token_2__c });
    }

    /** Splits a token into the given number of 255-character parts (null parts when shorter). */
    private static List<String> split(String value, Integer parts, String kind) {
        if (value != null && value.length() > PART * parts) {
            // Only the length is reported: never put a token in an error message.
            throw new CalloutException('The CRM returned a ' + kind + ' token of ' + value.length()
                + ' characters; ZeroClick can store up to ' + (PART * parts) + '.');
        }
        List<String> result = new List<String>();
        for (Integer i = 0; i < parts; i++) {
            Integer start = i * PART;
            result.add(value == null || value.length() <= start ? null : value.substring(start, Math.min(value.length(), start + PART)));
        }
        return result;
    }

    private static String join(List<String> parts) {
        String result = '';
        for (String part : parts) {
            if (part != null) result += part;
        }
        return String.isBlank(result) ? null : result;
    }

    /** Existing token row for the provider, or a new unsaved one. */
    private static CRM_OAuth_Token__c tokenRow(String provider) {
        String name = rowName(provider);
        CRM_OAuth_Token__c token = CRM_OAuth_Token__c.getValues(name);
        return token != null ? token : new CRM_OAuth_Token__c(Name = name);
    }

    /** Row name is the provider in lowercase, so 'HubSpot' and 'hubspot' share one row. */
    private static String rowName(String provider) {
        return provider == null ? '' : provider.trim().toLowerCase();
    }
}