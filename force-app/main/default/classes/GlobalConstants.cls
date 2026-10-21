/**************************************
* @Name              : GlobalConstants
* @Description       : Static Utility to store all the static global constants.
* @Author            : Yamini Sharma
* @Date              : 05-06-2025
***************************************/

public class GlobalConstants {

    //Callout Constants
    public static final String POST_METHOD = 'POST';
    public static final String GET_METHOD = 'GET';
    public static final String GRANT_TYPE = 'grant_type=';
    public static final String CLIENT_ID = '&client_id=';
    public static final String CLIENT_SECRET = '&client_secret=';
    public static final String ACCESS_TOKEN = 'access_token';
    public static final String CALLOUT_UTILITY = 'CalloutUtility';
    public static final String ACCESS_TOKEN_METHOD = 'getAccessToken';
    public static final String GET_SOBJECT_RECORDS = 'getSObjectRecords';
    public static final String PROCESSED = 'processed';
    public static final String ERRORED = 'errored';
    
    //Integration Log Constants
    public static final String INTEGRATION_HANDLER = 'BaseIntegrationLogHandler';
    public Static final String METHOD_NAME_UPSERT_INTEGRATION_LOG_RECORD = 'upsertIntegrationLogs';
    
    //Platform Event related Constants
    public static final String GENERIC_PLATFORM_EVENT_PUBLISHER = 'GenericPlatformEventPublishHelper';
    public static final String PUBLISH_INTEGRATION_LOG_EVENT = 'publishIntegrationLogEvent';
    public static final String PUBLISH_ERROR_LOG_EVENT = 'publishErrorLogEvent';
    public static final String INTEGRATION_EVENT_HANDLER = 'IntegrationLogEventHandler';
    public Static final String INSERT_INTEGRATION_LOG = 'insertIntegrationLog';
    
    //Error Log Constants
    public static final String ERROR_HANDLER = 'BaseErrorLogHandler';
    public Static final String METHOD_NAME_INSERT_ERROR_LOG_RECORD = 'insertErrorLogs';
    public Static final String METHOD_NAME_INSERT_ERROR_LOG = 'insertErrorLog';
    
    //Qualified API Name for getting sandbox to Production callout details
    public Static final String SANDBOX_PRODUCTION_INTEGRATION = 'Sandbox_Production_Integration';
    
    //RecordType Name, Subject and Domain Name of the Contact which is as a Employee for the Salary Generation
    public Static final String EMPLOYEE_RECORD_TYPE = 'Employee';
    public Static final String LEAVE_REQUEST = 'Leave Request - ';
    public Static final String DOMAIN_NAME = '@codmsoftware.co.uk';
    public Static final String SALARY_INFO = 'Salary_Info';
    public Static final String APPROVED = 'Approved';
    public Static final String[] BELOW_TWENTY = new String[]{ '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
                                             'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen' };
    public Static final String[] TENS = new String[]{ '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety' };                                             
    public Static final String ONLY = ' Only';
    public Static final String ZERO = 'Zero';
    public Static final String THOUSAND = ' Thousand ';
    public Static final String HUNDRED = ' Hundred ';
    public Static final String MONTHLY_SALARY_BATCH = 'GenerateMonthlySalaryBatch';
    public Static final String EXECUTE = 'execute';
    public Static final String DATE_PATTERN = '(\\d{1,2})[-/](\\d{1,2})[-/](\\d{4})';
    public Static final String INBOUND_EMAIL = 'InboundEmailService';
    public Static final String HANDLE_INBOUND_EMAIL = 'handleInboundEmail';
    public Static final String TODAY = 'today';
    public Static final String TOMORROW = 'tomorrow';
    public Static final String ClassNameLeadController = 'LeadController';
    public Static final String MethodNameGetPicklistValues = 'getPicklistValues';
    public Static final String MethodNameGetUserSelectedColumns = 'getUserSelectedColumns';
    public Static final String MethodNameGetSavedSelectedFields  = 'getSavedSelectedFields';
    public Static final String MethodNameGetDefaultColumns   = 'getDefaultColumns';
    public Static final String MethodNameGetLeadData = 'getLeadData';
    public Static final String MethodNameGetLeadOwners = 'getLeadOwners';
    public Static final String MethodNameBuildInClause  = 'buildInClause';
    public Static final String MethodNameGetAllLeadsMeta = 'getAllLeadsMeta';
    public Static final String MethodNameGetLeadFieldSetFields = 'getLeadFieldSetFields';
    
    public Static final String ClassNameLeadKanbanController = 'LeadKanbanController';
    public Static final String MethodNameGetLeadsByStatus = 'getLeadsByStatus';
    public Static final String MethodNameUpdateLeadStatus = 'updateLeadStatus';
    
    public Static final String ClassNameCSVImportController = 'CSVImportController';
    public Static final String MethodNameImportCSV = 'importCSV';
    public Static final String ErrorHigh = 'High';
    public Static final String ErrorMedium = 'Medium';
    public Static final String ErrorLow = 'Low';
    
    public Static final String MethodNameParseLine = 'parseLine';
    public Static final String ClassNameCSVUtils = 'CSVUtils';
    public Static final String MethodNameMapLead = 'mapLead';
    
    //public Static final String MethodNameSplitLines = 'splitLines';
   
    public Static final String ClassNameCSVLeadBatch = 'CSVLeadBatch';
    public Static final String MethodNameExecute = 'execute'; 
    public Static final String MethodNameStart = 'start';
    Public Static final String MethodNameFinish = 'finish';
    Public Static final String CSVLeadBatch_Constructor = 'CSVLeadBatch Constructor';
    Public Static final String MethodNameSplitLines = 'splitLines';
     Public Static final String ErrorWhileInsertLeadInExecuteMethod = 'errorWhileInsertLeadInExecuteMethod';
    
     public Static final String ClassNameMetadataUtil = 'MetadataUtil';
     public Static final String MethodNameSaveSelectedFields = 'saveSelectedFields';
     public Static final String MethodNameUpsertCMDRecord = 'upsertCMDRecord';
     public Static final String MethodNameCreateCMDRecord = 'createCMDRecord';
     public Static final String MethodNameUpdateCMDRecord = 'updateCMDRecord';
     public Static final String MethodNameDeployCMD = 'deployCMD';
    
     // HubSpot Data Sync 
     public Static final String CLASS_NAME_HUBSPOT_DATASYNC = 'HubSpotDataSync';
     public Static final String METHOD_NAME_EXECUTE = 'execute';
     public Static final String EXCEPTION_MESSAGE = 'HubSpot callout failed. StatusCode=';
     public Static final String RESPONSE = ', Response=';
    
     public static final Map<String, String> COUNTRY_REGION_MAP = new Map<String, String>{

        // ---------- NORTH AMERICA ----------
        'United States' => 'North America',
        'Canada' => 'North America',
        'Mexico' => 'North America',
        'Anguilla' => 'North America',
        'Antigua and Barbuda' => 'North America',
        'Aruba' => 'North America',
        'Bahamas' => 'North America',
        'Barbados' => 'North America',
        'Belize' => 'North America',
        'Bermuda' => 'North America',
        'Bonaire, Sint Eustatius and Saba' => 'North America',
        'Cayman Islands' => 'North America',
        'Costa Rica' => 'North America',
        'Cuba' => 'North America',
        'Curaçao' => 'North America',
        'Dominica' => 'North America',
        'Dominican Republic' => 'North America',
        'El Salvador' => 'North America',
        'Grenada' => 'North America',
        'Guadeloupe' => 'North America',
        'Guatemala' => 'North America',
        'Haiti' => 'North America',
        'Honduras' => 'North America',
        'Jamaica' => 'North America',
        'Martinique' => 'North America',
        'Montserrat' => 'North America',
        'Nicaragua' => 'North America',
        'Panama' => 'North America',
        'Saint Barthélemy' => 'North America',
        'Saint Kitts and Nevis' => 'North America',
        'Saint Lucia' => 'North America',
        'Saint Martin (French part)' => 'North America',
        'Saint Pierre and Miquelon' => 'North America',
        'Saint Vincent and the Grenadines' => 'North America',
        'Trinidad and Tobago' => 'North America',
        'Turks and Caicos Islands' => 'North America',
        'Virgin Islands, British' => 'North America',

        // ---------- SOUTH AMERICA ----------
        'Argentina' => 'South America',
        'Bolivia, Plurinational State of' => 'South America',
        'Brazil' => 'South America',
        'Chile' => 'South America',
        'Colombia' => 'South America',
        'Ecuador' => 'South America',
        'Falkland Islands (Malvinas)' => 'South America',
        'French Guiana' => 'South America',
        'Guyana' => 'South America',
        'Paraguay' => 'South America',
        'Peru' => 'South America',
        'Suriname' => 'South America',
        'Uruguay' => 'South America',
        'Venezuela, Bolivarian Republic of' => 'South America',

        // ---------- EUROPE ----------
        'Aland Islands' => 'Europe',
        'Albania' => 'Europe',
        'Andorra' => 'Europe',
        'Austria' => 'Europe',
        'Belarus' => 'Europe',
        'Belgium' => 'Europe',
        'Bosnia and Herzegovina' => 'Europe',
        'Bulgaria' => 'Europe',
        'Croatia' => 'Europe',
        'Cyprus' => 'Europe',
        'Czech Republic' => 'Europe',
        'Czechoslovakia not otherwise specified' => 'Europe',
        'Denmark' => 'Europe',
        'Estonia' => 'Europe',
        'Faroe Islands' => 'Europe',
        'Finland' => 'Europe',
        'France' => 'Europe',
        'Germany' => 'Europe',
        'Gibraltar' => 'Europe',
        'Greece' => 'Europe',
        'Guernsey' => 'Europe',
        'Holy See (Vatican City State)' => 'Europe',
        'Hungary' => 'Europe',
        'Iceland' => 'Europe',
        'Ireland' => 'Europe',
        'Isle of Man' => 'Europe',
        'Italy' => 'Europe',
        'Jersey' => 'Europe',
        'Latvia' => 'Europe',
        'Liechtenstein' => 'Europe',
        'Lithuania' => 'Europe',
        'Luxembourg' => 'Europe',
        'Macedonia, the former Yugoslav Republic of' => 'Europe',
        'Malta' => 'Europe',
        'Moldova, Republic of' => 'Europe',
        'Monaco' => 'Europe',
        'Montenegro' => 'Europe',
        'Netherlands' => 'Europe',
        'Norway' => 'Europe',
        'Poland' => 'Europe',
        'Portugal' => 'Europe',
        'Romania' => 'Europe',
        'Russian Federation' => 'Europe',
        'San Marino' => 'Europe',
        'Serbia' => 'Europe',
        'Slovakia' => 'Europe',
        'Slovenia' => 'Europe',
        'Spain' => 'Europe',
        'Svalbard and Jan Mayen' => 'Europe',
        'Sweden' => 'Europe',
        'Switzerland' => 'Europe',
        'Ukraine' => 'Europe',
        'United Kingdom' => 'Europe',
        'Yugoslavia not otherwise specified' => 'Europe',

        // ---------- ASIA ----------
        'Afghanistan' => 'Asia',
        'Armenia' => 'Asia',
        'Azerbaijan' => 'Asia',
        'Bangladesh' => 'Asia',
        'Bhutan' => 'Asia',
        'Brunei Darussalam' => 'Asia',
        'Cambodia' => 'Asia',
        'China' => 'Asia',
        'Georgia' => 'Asia',
        'India' => 'Asia',
        'Indonesia' => 'Asia',
        'Japan' => 'Asia',
        'Kazakhstan' => 'Asia',
        'Korea, Democratic People\'s Republic of' => 'Asia',
        'Korea, Republic of' => 'Asia',
        'Kyrgyzstan' => 'Asia',
        'Lao People\'s Democratic Republic' => 'Asia',
        'Macao' => 'Asia',
        'Malaysia' => 'Asia',
        'Maldives' => 'Asia',
        'Mongolia' => 'Asia',
        'Myanmar' => 'Asia',
        'Nepal' => 'Asia',
        'Pakistan' => 'Asia',
        'Philippines' => 'Asia',
        'Singapore' => 'Asia',
        'Sri Lanka' => 'Asia',
        'Taiwan' => 'Asia',
        'Tajikistan' => 'Asia',
        'Thailand' => 'Asia',
        'Timor-Leste' => 'Asia',
        'Turkmenistan' => 'Asia',
        'Uzbekistan' => 'Asia',
        'Vietnam' => 'Asia',

        // ---------- OCEANIA ----------
        'Australia' => 'Oceania',
        'Christmas Island' => 'Oceania',
        'Cocos (Keeling) Islands' => 'Oceania',
        'Cook Islands' => 'Oceania',
        'Fiji' => 'Oceania',
        'Kiribati' => 'Oceania',
        'Nauru' => 'Oceania',
        'New Caledonia' => 'Oceania',
        'New Zealand' => 'Oceania',
        'Niue' => 'Oceania',
        'Norfolk Island' => 'Oceania',
        'Papua New Guinea' => 'Oceania',
        'Pitcairn' => 'Oceania',
        'Samoa' => 'Oceania',
        'Solomon Islands' => 'Oceania',
        'Tokelau' => 'Oceania',
        'Tonga' => 'Oceania',
        'Tuvalu' => 'Oceania',
        'Vanuatu' => 'Oceania',
        'Wallis and Futuna' => 'Oceania',

        // ---------- AFRICA & MIDDLE EAST ----------
        'Algeria' => 'Africa & Middle East',
        'Angola' => 'Africa & Middle East',
        'Bahrain' => 'Africa & Middle East',
        'Benin' => 'Africa & Middle East',
        'Botswana' => 'Africa & Middle East',
        'Burkina Faso' => 'Africa & Middle East',
        'Burundi' => 'Africa & Middle East',
        'Cameroon' => 'Africa & Middle East',
        'Cape Verde' => 'Africa & Middle East',
        'Central African Republic' => 'Africa & Middle East',
        'Chad' => 'Africa & Middle East',
        'Comoros' => 'Africa & Middle East',
        'Congo' => 'Africa & Middle East',
        'Congo, the Democratic Republic of the' => 'Africa & Middle East',
        'Cote d\'Ivoire' => 'Africa & Middle East',
        'Djibouti' => 'Africa & Middle East',
        'Egypt' => 'Africa & Middle East',
        'Eritrea' => 'Africa & Middle East',
        'Ethiopia' => 'Africa & Middle East',
        'Gabon' => 'Africa & Middle East',
        'Gambia' => 'Africa & Middle East',
        'Ghana' => 'Africa & Middle East',
        'Guinea' => 'Africa & Middle East',
        'Guinea-Bissau' => 'Africa & Middle East',
        'Iran, Islamic Republic of' => 'Africa & Middle East',
        'Iraq' => 'Africa & Middle East',
        'Israel' => 'Africa & Middle East',
        'Jordan' => 'Africa & Middle East',
        'Kenya' => 'Africa & Middle East',
        'Kuwait' => 'Africa & Middle East',
        'Lebanon' => 'Africa & Middle East',
        'Lesotho' => 'Africa & Middle East',
        'Liberia' => 'Africa & Middle East',
        'Libya' => 'Africa & Middle East',
        'Madagascar' => 'Africa & Middle East',
        'Malawi' => 'Africa & Middle East',
        'Mali' => 'Africa & Middle East',
        'Mauritania' => 'Africa & Middle East',
        'Mauritius' => 'Africa & Middle East',
        'Mayotte' => 'Africa & Middle East',
        'Morocco' => 'Africa & Middle East',
        'Mozambique' => 'Africa & Middle East',
        'Namibia' => 'Africa & Middle East',
        'Niger' => 'Africa & Middle East',
        'Nigeria' => 'Africa & Middle East',
        'Oman' => 'Africa & Middle East',
        'Palestine' => 'Africa & Middle East',
        'Qatar' => 'Africa & Middle East',
        'Reunion' => 'Africa & Middle East',
        'Rwanda' => 'Africa & Middle East',
        'Sao Tome and Principe' => 'Africa & Middle East',
        'Saudi Arabia' => 'Africa & Middle East',
        'Senegal' => 'Africa & Middle East',
        'Seychelles' => 'Africa & Middle East',
        'Sierra Leone' => 'Africa & Middle East',
        'Somalia' => 'Africa & Middle East',
        'South Africa' => 'Africa & Middle East',
        'South Sudan' => 'Africa & Middle East',
        'Sudan' => 'Africa & Middle East',
        'Swaziland' => 'Africa & Middle East',
        'Syrian Arab Republic' => 'Africa & Middle East',
        'Tanzania, United Republic of' => 'Africa & Middle East',
        'Togo' => 'Africa & Middle East',
        'Tunisia' => 'Africa & Middle East',
        'Turkey' => 'Africa & Middle East',
        'Uganda' => 'Africa & Middle East',
        'United Arab Emirates' => 'Africa & Middle East',
        'Western Sahara' => 'Africa & Middle East',
        'Yemen' => 'Africa & Middle East',
        'Zambia' => 'Africa & Middle East',
        'Zimbabwe' => 'Africa & Middle East'
    };   
}