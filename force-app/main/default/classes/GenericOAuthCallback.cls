/**
 * Class Name  : GenericOAuthCallback
 * Description : Controller of the ZeroClickOAuthCallback Visualforce page: the address a CRM
 *               (HubSpot, Zoho, Monday) sends the user back to after they approve ZeroClick.
 *               The page runs as the logged-in Salesforce user, so nothing is exposed publicly.
 *
 *               Flow: Connect button -> createState() builds a signed one-time state -> CRM login ->
 *               this page -> handleCallback() checks the state, swaps the code for tokens
 *               (stored only through OAuthTokenService), marks the CRM connected on
 *               Integration_Status__c and tells the Integrations tab.
 */
public with sharing class GenericOAuthCallback {

    /** How long a Connect attempt may take before its state expires. */
    @TestVisible
    private static final Integer STATE_LIFETIME_MINUTES = 10;

    private static final String INVALID_STATE =
        'This connection link is not valid. Please go back to Integrations and click Connect again.';
    private static final String EXPIRED_STATE =
        'This connection link has expired. Please go back to Integrations and click Connect again.';

    public Boolean isCallback   { get; private set; }
    public Boolean success      { get; private set; }
    public String  provider     { get; private set; }
    public String  message      { get; private set; }
    public String  callbackUrl  { get; private set; }
    public String  targetOrigin { get; private set; }
    /** Connected, but something still needs attention (e.g. Monday app without write access). */
    public String  warning      { get; private set; }

    /** Scopes the Monday app must grant for ZeroClick to create and update items. */
    @TestVisible
    private static final List<String> MONDAY_REQUIRED_SCOPES = new List<String>{ 'boards:read', 'boards:write' };

    public GenericOAuthCallback() {
        isCallback   = false;
        success      = false;
        provider     = '';
        message      = '';
        callbackUrl  = OAuthProviderConfig.callbackUrl();
        // Only the Lightning app of this org may receive the result message.
        targetOrigin = 'https://' + DomainCreator.getLightningHostname();
        warning      = '';
    }

    /**
     * Page action, runs when the page loads (callouts and DML are allowed here, not in the constructor).
     */
    public PageReference handleCallback() {
        Map<String, String> params = ApexPages.currentPage().getParameters();
        String code  = params.get('code');
        String state = params.get('state');
        String error = params.get('error');

        isCallback = String.isNotBlank(code) || String.isNotBlank(state) || String.isNotBlank(error);
        if (!isCallback) {
            return null; // Opened directly: the page shows the address to register in the CRM app.
        }

        try {
            provider = verifyState(state);

            if (error == 'invalid_scope') {
                throw new CalloutException('The ' + provider + ' app does not allow the permissions ZeroClick asked for. '
                    + 'Open the app in the ' + provider + ' developer console, enable the permissions listed in the '
                    + 'ZeroClick setup guide, save, and click Connect again.');
            }
            if (String.isNotBlank(error)) {
                String description = params.get('error_description');
                throw new CalloutException('The CRM did not approve the connection: '
                    + (String.isNotBlank(description) ? description : error));
            }
            if (String.isBlank(code)) {
                throw new CalloutException('The CRM did not return an authorization code.');
            }

            warning = exchangeToken(OAuthProviderConfig.get(provider), code, provider);
            success = true;
            message = String.isBlank(warning)
                ? 'Connected. You can close this window.'
                : 'Connected, but one more step is needed:';
        } catch (DmlException e) {
            // A database error message can contain the values being saved (the tokens): never show it.
            success = false;
            message = 'ZeroClick could not save the connection to ' + provider
                + '. Please try again, or ask your Salesforce admin to check the CRM OAuth Token setting.';
            System.debug(LoggingLevel.WARN, 'GenericOAuthCallback: saving the connection failed for '
                + provider + ': ' + e.getDmlType(0));
        } catch (Exception e) {
            success = false;
            message = e.getMessage();
            System.debug(LoggingLevel.WARN, 'GenericOAuthCallback: connection failed for '
                + provider + ': ' + e.getMessage());
        }
        return null;
    }

    // ------------------------------------------------------------------ signed state

    /**
     * Builds the OAuth "state" sent to the CRM when Connect is clicked:
     * provider : user : expiry : signature. The signature is an HMAC made with the provider's
     * client secret, so the state cannot be forged and nothing has to be stored.
     */
    public static String createState(String providerName) {
        return createState(providerName, System.now().addMinutes(STATE_LIFETIME_MINUTES));
    }

    @TestVisible
    private static String createState(String providerName, Datetime expiresAt) {
        String p = providerName.trim().toLowerCase();
        String payload = p + ':' + UserInfo.getUserId() + ':' + expiresAt.getTime();
        return payload + ':' + sign(p, payload);
    }

    /** Returns the provider when the state is genuine, made for this user and not expired; throws otherwise. */
    @TestVisible
    private static String verifyState(String state) {
        List<String> parts = String.isBlank(state) ? new List<String>() : state.split(':');
        if (parts.size() != 4) {
            throw new CalloutException(INVALID_STATE);
        }
        String p = parts[0];
        String payload = parts[0] + ':' + parts[1] + ':' + parts[2];

        Long expiresAt;
        try {
            expiresAt = Long.valueOf(parts[2]);
        } catch (Exception e) {
            throw new CalloutException(INVALID_STATE);
        }
        // equals() is case-sensitive; the != operator on Strings is not.
        if (!sign(p, payload).equals(parts[3]) || !UserInfo.getUserId().equals(parts[1])) {
            throw new CalloutException(INVALID_STATE);
        }
        if (System.now().getTime() > expiresAt) {
            throw new CalloutException(EXPIRED_STATE);
        }
        return p;
    }

    @TestVisible
    private static String sign(String providerName, String payload) {
        String secret = OAuthProviderConfig.get(providerName).clientSecret;
        if (String.isBlank(secret)) {
            throw new CalloutException('OAuth provider not configured: ' + providerName);
        }
        Blob mac = Crypto.generateMac('HmacSHA256', Blob.valueOf(payload), Blob.valueOf(secret));
        // URL-safe base64 without padding (never contains ':').
        return EncodingUtil.base64Encode(mac).replace('+', '-').replace('/', '_').replace('=', '');
    }

    // ------------------------------------------------------------------ token exchange

    /** Swaps the code for tokens and stores them; returns a warning to show, or '' when all is well. */
    private static String exchangeToken(
        OAuthProviderConfig.Provider cfg,
        String code,
        String provider
    ) {
        // Prepare the HTTP request to exchange the auth code for access token
        HttpRequest req = new HttpRequest();
        req.setEndpoint(cfg.tokenUrl);
        req.setMethod('POST');
        req.setHeader('Content-Type', 'application/x-www-form-urlencoded');

        // Must be exactly the redirect_uri used for the login link.
        String redirectUri = OAuthProviderConfig.callbackUrl();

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
        System.debug('GenericOAuthCallback: token exchange status ' + res.getStatusCode() + ' for ' + provider);

        if (res.getStatusCode() != 200) {
            throw new CalloutException('Token exchange failed for ' + provider + ': ' + res.getBody());
        }

        // Parse JSON response
        Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        String accessToken = (String) result.get('access_token');
        String refreshToken = (String) result.get('refresh_token');

        if (String.isBlank(accessToken)) {
            // Only the field names are shown: the response may contain a refresh token.
            throw new CalloutException(
                'No access token returned. Response fields: ' + result.keySet()
            );
        }

        // Tokens are stored only through OAuthTokenService (protected CRM_OAuth_Token__c).
        OAuthTokenService.saveTokens(provider, accessToken, refreshToken);

        // Get or create the connection status record (Name match is case-insensitive in SOQL).
        List<Integration_Status__c> existing = [
            SELECT Id, Name, Provider__c, Is_Connected__c, Last_Connected_At__c
            FROM Integration_Status__c
            WHERE Name = :provider
            LIMIT 1
        ];
        Integration_Status__c cs;
        if (existing.isEmpty()) {
            cs = new Integration_Status__c();
            cs.Name = provider;
            cs.Provider__c = provider;
        } else {
            cs = existing[0];
        }

        // Update connection info
        cs.Is_Connected__c = true;
        cs.Last_Connected_At__c = System.now();
        upsert cs;

        return grantedScopeWarning(provider, result.get('scope'));
    }

    /**
     * Monday grants the scopes enabled on the Monday app. Without boards:write ZeroClick can read
     * boards but not create or update items, so say exactly what to enable.
     */
    @TestVisible
    private static String grantedScopeWarning(String provider, Object grantedScope) {
        if (provider == null || !provider.equalsIgnoreCase('monday') || grantedScope == null) return '';
        String granted = ' ' + String.valueOf(grantedScope).replace(',', ' ') + ' ';
        List<String> missing = new List<String>();
        for (String scope : MONDAY_REQUIRED_SCOPES) {
            if (!granted.containsIgnoreCase(' ' + scope + ' ')) missing.add(scope);
        }
        if (missing.isEmpty()) return '';
        return 'Your Monday app does not allow ' + String.join(missing, ' and ') + ', so ZeroClick cannot create or '
            + 'update Monday items yet. In the Monday Developer Center open the app, go to OAuth & Permissions, '
            + 'tick ' + String.join(missing, ' and ') + ', save, then click Connect again.';
    }
}