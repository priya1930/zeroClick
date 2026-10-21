/**
 *
 * Class Name      : LeadController
 * Author          : Chander kant
 * Created Date    : Feb 24, 2026
 *  
 */
public with sharing class LeadController { 
    @AuraEnabled
    public static List<SObject> getLeadData(String fieldSetName, Integer offsetSize, Integer limitSize, String filtersJSON) {
        try {
            System.debug('filtersJSON::6:: '+ filtersJSON);
              System.debug('offsetSize::6:: '+ offsetSize);
                System.debug('limitSize::6:: '+ limitSize);
                  System.debug('fieldSetName::6:: '+ fieldSetName);
            Schema.SObjectType sObjectType = Lead.SObjectType;
            Schema.DescribeSObjectResult describe = sObjectType.getDescribe();
            Map<String, Schema.FieldSet> fieldSetMap = describe.fieldSets.getMap();

            if (!fieldSetMap.containsKey(fieldSetName)) {
                throw new AuraHandledException('Field Set not found: ' + fieldSetName);
            }

            Schema.FieldSet fieldSet = fieldSetMap.get(fieldSetName);
            List<String> fieldNames = new List<String>();
            for (Schema.FieldSetMember f : fieldSet.getFields()) {
                fieldNames.add(f.getFieldPath());
            }

            if (!fieldNames.contains('Id')) fieldNames.add('Id');
            if (!fieldNames.contains('CreatedDate')) fieldNames.add('CreatedDate');
            // if (!fieldNames.contains('LinkedIn_URL__c')) fieldNames.add('LinkedIn_URL__c');

            String baseQuery = 'SELECT ' + String.join(fieldNames, ',') +
                ', TYPEOF Owner WHEN User THEN Name, FullPhotoUrl END ' + 'FROM Lead where IsConverted = false';

            if (String.isNotBlank(filtersJSON)) {
                Map<String, Object> filters = (Map<String, Object>) JSON.deserializeUntyped(filtersJSON);
					System.debug('filters::30:: '+ filters);
              //-------------------------------------
                if (filters.containsKey('owner')) {
                    Object ownerVal = filters.get('owner');
                    List<Object> ownerId = new List<Object>();
                    
                    // If it's already a list
                    if (ownerVal instanceof List<Object>) {
                        ownerId = (List<Object>) ownerVal;
                    }
                    // If it's a single string, wrap it into a list
                    else {
                        ownerId.add(ownerVal);
                    }
                    System.debug('ownerId::33::' + ownerId);
                    if (!ownerId.isEmpty() && ownerId != null) {
                        baseQuery += ' AND OwnerId IN (' + buildInClause(ownerId) + ')';
                    }
                }

             


              //--------------------------------------
                if (filters.containsKey('categories')) {
                    List<Object> cats = (List<Object>) filters.get('categories');
                    if (!cats.isEmpty()) {
                        System.debug('cats:::53::::: '+ cats);
                        baseQuery += ' AND Industry IN ('+ buildInClause(cats) +')';
                    }
                } 
                System.debug('baseQuery:::::: line 57 :::: '+ baseQuery); 
                             
                if (filters.containsKey('funding')) {
                    Map<String, Object> funding = (Map<String, Object>) filters.get('funding');
                    if (funding != null && funding.containsKey('stages')) {
                        List<Object> stages = (List<Object>) funding.get('stages');
                        if (!stages.isEmpty()) {
                            baseQuery += ' AND Funding_Stage__c IN (' + buildInClause(stages) + ')';
                        }
                    }
                }

                if (filters.containsKey('technologies')) {
                    List<Object> techs = (List<Object>) filters.get('technologies');
                    if (!techs.isEmpty()) {
                        baseQuery += ' AND Technology__c INCLUDES (' + buildInClause(techs) + ')';
                    }
                }
             

              if (filters != null && filters.containsKey('company')) {

                        Map<String, Object> comp = (Map<String, Object>) filters.get('company');

                        if (comp != null && comp.containsKey('location')) {

                            Map<String, Object> locationMap =
                                (Map<String, Object>) comp.get('location');

                            if (locationMap != null) {

                                // Country filter
                                if (locationMap.containsKey('country') &&
                                    String.isNotBlank(String.valueOf(locationMap.get('country')))) {

                                    baseQuery += ' AND Country = \'' +
                                        String.escapeSingleQuotes(String.valueOf(locationMap.get('country'))) +
                                        '\'';
                                }

                                // Region filter
                                if (locationMap.containsKey('region') &&
                                    String.isNotBlank(String.valueOf(locationMap.get('region'))) &&
                                    String.valueOf(locationMap.get('region')).toLowerCase() != 'all') {

                                    baseQuery += ' AND Region__c = \'' +
                                        String.escapeSingleQuotes(String.valueOf(locationMap.get('region'))) +
                                        '\'';
                                }

                                // States filter (IN clause)
                                if (locationMap.containsKey('states') &&
                                    locationMap.get('states') != null) {

                                    List<Object> states =
                                        (List<Object>) locationMap.get('states');

                                    if (!states.isEmpty()) {
                                        baseQuery += ' AND State IN (' +
                                            buildInClause(states) +
                                            ')';
                                    }
                                }
                            }
                        }
                    }


                if (filters.containsKey('people')) {
                    Map<String, Object> ppl = (Map<String, Object>) filters.get('people');
                    if (ppl != null) {
                        if (ppl.containsKey('title') && String.valueOf(ppl.get('title')) != '') {
                            baseQuery += ' AND Title LIKE \'%' + String.escapeSingleQuotes(String.valueOf(ppl.get('title'))) + '%\'';
                        }
                          // 🔹 Filter by Lead Name
                        if (ppl.containsKey('name') && String.isNotBlank(String.valueOf(ppl.get('name')))) {
                            baseQuery += ' AND Name LIKE \'%' +
                                String.escapeSingleQuotes(String.valueOf(ppl.get('name'))) + '%\'';
                        }
                        if (ppl.containsKey('department') && String.valueOf(ppl.get('department')) != '') {
                            baseQuery += ' AND Department__c LIKE \'%' + String.escapeSingleQuotes(String.valueOf(ppl.get('department'))) + '%\'';
                        }
                    }
                }
                // --------------------------------------
                // DATE FILTER (CreatedDate)
              if (filters != null && filters.containsKey('date')) {

    Map<String, Object> dateMap = (Map<String, Object>) filters.get('date');

    if (dateMap != null && dateMap.containsKey('type')) {

        String type = (String) dateMap.get('type');

        // Handle standard date filters using SOQL Date Literals (BEST PRACTICE)
        if (type == 'TODAY') {
            baseQuery += ' AND CreatedDate = TODAY';

        } else if (type == 'YESTERDAY') {
            baseQuery += ' AND CreatedDate = YESTERDAY';

        } else if (type == 'LAST_WEEK') {
            baseQuery += ' AND CreatedDate = LAST_WEEK';

        } else if (type == 'THIS_WEEK') {
            baseQuery += ' AND CreatedDate = THIS_WEEK';

        } else if (type == 'THIS_MONTH') {
            baseQuery += ' AND CreatedDate = THIS_MONTH';

        } else if (type == 'LAST_MONTH') {
            baseQuery += ' AND CreatedDate = LAST_MONTH';

        } else if (type == 'THIS_YEAR') {
            baseQuery += ' AND CreatedDate = THIS_YEAR';

        } else if (type == 'LAST_YEAR') {
            baseQuery += ' AND CreatedDate = LAST_YEAR';

        }
        // CUSTOM RANGE (uses UI provided from/to)
        else if (type == 'CUSTOM') {
			system.debug('enter in custom ');
            String fromDateStr = (String) dateMap.get('from');
            String toDateStr   = (String) dateMap.get('to');

            if (String.isNotBlank(fromDateStr) && String.isNotBlank(toDateStr)) {

                Date fromDate = Date.valueOf(fromDateStr);
                Date toDate   = Date.valueOf(toDateStr);

                // Use GMT to avoid timezone issues
                Datetime fromDateTime = Datetime.newInstanceGmt(
                    fromDate.year(), fromDate.month(), fromDate.day(),
                    0, 0, 0
                );

                Datetime toDateTime = Datetime.newInstanceGmt(
                    toDate.year(), toDate.month(), toDate.day(),
                    23, 59, 59
                );

                baseQuery += ' AND CreatedDate >= :fromDateTime';
                baseQuery += ' AND CreatedDate <= :toDateTime';
            }
        }
    }
}


            }

            // baseQuery += ' ORDER BY CreatedDate DESC LIMIT ' + limitSize + ' OFFSET ' + offsetSize;
            baseQuery += ' ORDER BY LeadScore__c DESC LIMIT ' + limitSize + ' OFFSET ' + offsetSize;

            System.debug('baseQuery::97:: '+ baseQuery);
            List<sobject> listofleads = database.query(baseQuery);
            System.debug('listofleads::108:::'+ listofleads);
            return Database.query(baseQuery);

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetLeadData,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
              return new List<SObject>();
            // throw new AuraHandledException(e.getMessage());
        }
    }


    private static String buildInClause(List<Object> values) {
        try {

            List<String> formatted = new List<String>();
            for (Object val : values) {
                formatted.add('\'' + String.escapeSingleQuotes(String.valueOf(val)) + '\'');
            }
            return String.join(formatted, ',');

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameBuildInClause,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
            return '';
            // throw e;
        }
    }

    @AuraEnabled
    public static List<Lead> getAllLeadsMeta() {
        try {

            return [
                SELECT Id, Country, Company, Status
                FROM Lead
                WHERE Country != null OR Company != null OR Status != null
            ];

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetAllLeadsMeta,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
            return new List<Lead>();
            // throw e;
        }
    }


    public class FieldInfo {
        @AuraEnabled public String label;
        @AuraEnabled public String apiName;
    }


    @AuraEnabled
    public static List<FieldInfo> getLeadFieldSetFields(String fieldSetName) {
        try {

            List<FieldInfo> fields = new List<FieldInfo>();
            Schema.SObjectType sObjectType = Schema.getGlobalDescribe().get('Lead');
            Schema.DescribeSObjectResult describe = sObjectType.getDescribe();
            Map<String, Schema.FieldSet> fieldSetMap = describe.fieldSets.getMap();

            if (!fieldSetMap.containsKey(fieldSetName)) {
                throw new AuraHandledException('Field Set not found: ' + fieldSetName);
            }

            Schema.FieldSet fieldSet = fieldSetMap.get(fieldSetName);

            for (Schema.FieldSetMember f : fieldSet.getFields()) {
                FieldInfo fi = new FieldInfo();
                fi.label = f.getLabel();
                fi.apiName = f.getFieldPath();
                fields.add(fi);
            }

            return fields;

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetLeadFieldSetFields,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
               return new List<FieldInfo>();
            // throw new AuraHandledException(e.getMessage());
        }
    }


    @AuraEnabled
    public static List<User> getLeadOwners() {
        try {

            // return [
            //     SELECT Id, Name 
            //     FROM User 
            //     WHERE IsActive = true AND Profile.Name != Null 
            //     AND Profile.UserLicense.Name NOT IN ('Chatter Free', 'Chatter External')
            //     ORDER BY Name
            // ];

           return[SELECT Id, Name, ManagerId, Manager.Name
                    FROM User
                    WHERE ManagerId =:UserInfo.getUserId() AND isActive = true]; //'005gD000000GAQ1QAO']

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetLeadOwners,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
               return new List<User>();
            // throw e;
        }
    }


    @AuraEnabled
    public static List<String> getPicklistValues(String fieldName) {
        try {

            List<String> picklistValues = new List<String>();
            Schema.DescribeFieldResult fieldResult = Lead.SObjectType.getDescribe().fields.getMap().get(fieldName).getDescribe();

            for (Schema.PicklistEntry entry : fieldResult.getPicklistValues()) {
                picklistValues.add(entry.getLabel());
            }
            return picklistValues;

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetPicklistValues,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
            return new List<String>();
            // throw e;
        }
    }


    @AuraEnabled
    public static List<LeadController.FieldInfo> getUserSelectedColumns(String userId) {
        try {

            List<Zeroclick_Selected_Column__mdt> metaList = [
                SELECT Lead_selected_fields__c
                FROM Zeroclick_Selected_Column__mdt
                WHERE User_ID__c = :userId
                LIMIT 1
            ];

            if (metaList.isEmpty()) {
                return new List<FieldInfo>();
            }

            String jsonFields = metaList[0].Lead_selected_fields__c;
            List<Object> rawList = (List<Object>) JSON.deserializeUntyped(jsonFields);

            List<FieldInfo> result = new List<FieldInfo>();

            for (Object o : rawList) {
                Map<String, Object> mapObj = (Map<String, Object>) o;

                FieldInfo fi = new FieldInfo();
                fi.apiName = (String) mapObj.get('apiName');
                fi.label = (String) mapObj.get('label');

                result.add(fi);
            }

            return result;

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetUserSelectedColumns,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
            return new List<LeadController.FieldInfo>();
            // throw e;
        }
    }


    @AuraEnabled
    public static String getSavedSelectedFields(String userId) {
        try {

            Zeroclick_Selected_Column__mdt rec = [
                SELECT Lead_selected_fields__c
                FROM Zeroclick_Selected_Column__mdt
                WHERE User_ID__c = :userId
                LIMIT 1
            ];

            return rec.Lead_selected_fields__c;

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetSavedSelectedFields,
                GlobalConstants.ErrorHigh,
                e,
                null
            );
            return '';
            // throw e;
        }
    }


    @AuraEnabled
    public static List<LeadController.FieldInfo> getDefaultColumns() {
        try {

            List<Zeroclick_Selected_Column__mdt> metaList = [
                SELECT Lead_selected_fields__c
                FROM Zeroclick_Selected_Column__mdt
                WHERE User_ID__c = null
                LIMIT 1
            ];

            if (metaList.isEmpty()) {
                return new List<FieldInfo>();
            }

            String jsonFields = metaList[0].Lead_selected_fields__c;
            List<Object> rawList = (List<Object>) JSON.deserializeUntyped(jsonFields);

            List<FieldInfo> result = new List<FieldInfo>();
            for (Object o : rawList) {
                Map<String, Object> mapObj = (Map<String, Object>) o;

                FieldInfo fi = new FieldInfo();
                fi.apiName = (String) mapObj.get('apiName');
                fi.label = (String) mapObj.get('label');
                result.add(fi);
            }
            return result;

        } catch (Exception e) {
            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                GlobalConstants.MethodNameGetDefaultColumns, 
                GlobalConstants.ErrorHigh,
                e,
                null
            );
            return new List<LeadController.FieldInfo>();
            // throw e;
        }
    }

   
@AuraEnabled
public static LeadImportResponse getLeadImportData(String fieldSetName, String filtersJSON) {
    try {

        Schema.SObjectType sObjectType = Lead.SObjectType;
        Schema.DescribeSObjectResult describe = sObjectType.getDescribe();
        Map<String, Schema.FieldSet> fieldSetMap = describe.fieldSets.getMap();

        if (!fieldSetMap.containsKey(fieldSetName)) {
            throw new AuraHandledException('Field Set not found: ' + fieldSetName);
        }

        Schema.FieldSet fieldSet = fieldSetMap.get(fieldSetName);
        List<String> fieldNames = new List<String>();

        for (Schema.FieldSetMember f : fieldSet.getFields()) {
            fieldNames.add(f.getFieldPath());
        }

        if (!fieldNames.contains('Id')) fieldNames.add('Id');
        if (!fieldNames.contains('CreatedDate')) fieldNames.add('CreatedDate');

        // ✅ WHERE CLAUSE
        String whereClause = ' WHERE IsConverted = false ';

        if (String.isNotBlank(filtersJSON)) {

            Map<String, Object> filters =
                (Map<String, Object>) JSON.deserializeUntyped(filtersJSON);

            // OWNER FILTER
            if (filters.containsKey('owner')) {

                Object ownerVal = filters.get('owner');
                List<Object> ownerId = new List<Object>();

                if (ownerVal instanceof List<Object>) {   // ✅ FIXED HERE
                    ownerId = (List<Object>) ownerVal;
                } else if (ownerVal != null) {
                    ownerId.add(ownerVal);
                }

                if (!ownerId.isEmpty()) {
                    whereClause += ' AND OwnerId IN (' + buildInClause(ownerId) + ')';
                }
            }

            // CATEGORY FILTER
            if (filters.containsKey('categories')) {
                List<Object> cats = (List<Object>) filters.get('categories');
                if (cats != null && !cats.isEmpty()) {
                    whereClause += ' AND Lead_Category__c IN (' + buildInClause(cats) + ')';
                }
            }

            // TECHNOLOGY FILTER
            if (filters.containsKey('technologies')) {
                List<Object> techs = (List<Object>) filters.get('technologies');
                if (techs != null && !techs.isEmpty()) {
                    whereClause += ' AND Technology__c INCLUDES (' + buildInClause(techs) + ')';
                }
            }
            if (filters.containsKey('company')) {

                    Map<String, Object> comp =
                        (Map<String, Object>) filters.get('company');

                    if (comp != null) {

                        if (comp.containsKey('industry') &&
                            String.isNotBlank(String.valueOf(comp.get('industry')))) {

                            whereClause += ' AND Industry = \'' +
                                String.escapeSingleQuotes(String.valueOf(comp.get('industry'))) +
                                '\'';
                        }

                        if (comp.containsKey('name') &&
                            String.isNotBlank(String.valueOf(comp.get('name')))) {

                            whereClause += ' AND Company LIKE \'%' +
                                String.escapeSingleQuotes(String.valueOf(comp.get('name'))) +
                                '%\'';
                        }

                        if (comp.containsKey('revenue') &&
                            String.isNotBlank(String.valueOf(comp.get('revenue')))) {

                            whereClause += ' AND AnnualRevenue >= ' +
                                String.valueOf(comp.get('revenue'));
                        }

                        if (comp.containsKey('locations')) {
                            List<Object> locs =
                                (List<Object>) comp.get('locations');

                            if (locs != null && !locs.isEmpty()) {
                                whereClause += ' AND Region__c IN (' +
                                    buildInClause(locs) + ')';
                            }
                        }
                    }
                }

                /* ---------------- PEOPLE ---------------- */
                if (filters.containsKey('people')) {

                    Map<String, Object> ppl =
                        (Map<String, Object>) filters.get('people');

                    if (ppl != null) {

                        if (ppl.containsKey('title') &&
                            String.isNotBlank(String.valueOf(ppl.get('title')))) {

                            whereClause += ' AND Title LIKE \'%' +
                                String.escapeSingleQuotes(String.valueOf(ppl.get('title'))) +
                                '%\'';
                        }

                        if (ppl.containsKey('department') &&
                            String.isNotBlank(String.valueOf(ppl.get('department')))) {

                            whereClause += ' AND Department__c LIKE \'%' +
                                String.escapeSingleQuotes(String.valueOf(ppl.get('department'))) +
                                '%\'';
                        }
                    }
                }
            /* ---------------- DATE FILTER ---------------- */
            if (filters.containsKey('date')) {

                Map<String, Object> dateMap =
                    (Map<String, Object>) filters.get('date');

                if (dateMap != null) {

                    String type = (String) dateMap.get('type');

                    Date fromDate;
                    Date toDate;
                    Date today = Date.today();

                    if (type == 'TODAY') {

                        fromDate = today;
                        toDate   = today;

                    } else if (type == 'YESTERDAY') {

                        Date yesterday = today.addDays(-1);
                        fromDate = yesterday;
                        toDate   = yesterday;

                    } else if (type == 'THIS_MONTH') {

                        fromDate = Date.newInstance(today.year(), today.month(), 1);
                        toDate   = fromDate.addMonths(1).addDays(-1);

                    } else if (type == 'LAST_MONTH') {

                        Date lastMonth = today.addMonths(-1);
                        fromDate = Date.newInstance(lastMonth.year(), lastMonth.month(), 1);
                        toDate   = fromDate.addMonths(1).addDays(-1);

                    } else if (type == 'THIS_YEAR') {

                        fromDate = Date.newInstance(today.year(), 1, 1);
                        toDate   = Date.newInstance(today.year(), 12, 31);

                    } else if (type == 'LAST_YEAR') {

                        Integer lastYear = today.year() - 1;
                        fromDate = Date.newInstance(lastYear, 1, 1);
                        toDate   = Date.newInstance(lastYear, 12, 31);

                    } else if (type == 'CUSTOM') {

                        String fromStr = (String) dateMap.get('from');
                        String toStr   = (String) dateMap.get('to');

                        if (String.isNotBlank(fromStr) &&
                            String.isNotBlank(toStr)) {

                            fromDate = Date.valueOf(fromStr);
                            toDate   = Date.valueOf(toStr);
                        }
                    }

                    if (fromDate != null && toDate != null) {

                        Datetime fromDateTime =
                            Datetime.newInstance(
                                fromDate.year(),
                                fromDate.month(),
                                fromDate.day(),
                                0, 0, 0
                            );

                        Datetime toDateTime =
                            Datetime.newInstance(
                                toDate.year(),
                                toDate.month(),
                                toDate.day(),
                                23, 59, 59
                            );

                        whereClause +=
                            ' AND CreatedDate >= ' +
                            fromDateTime.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss\'Z\'');

                        whereClause +=
                            ' AND CreatedDate <= ' +
                            toDateTime.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss\'Z\'');
                    }
                }
            }
    
                
        }

        // ✅ COUNT QUERY (Safe for 1 lakh+)
        String countQuery = 'SELECT COUNT() FROM Lead ' + whereClause;
        Integer totalCount = Database.countQuery(countQuery);

        // ✅ DATA QUERY (Always limit!)
        String dataQuery =
            'SELECT ' + String.join(fieldNames, ',') +
            ', TYPEOF Owner WHEN User THEN Name, FullPhotoUrl END ' +
            'FROM Lead ' +
            whereClause +
            ' ORDER BY LeadScore__c DESC LIMIT 200';

        List<SObject> leads = Database.query(dataQuery);

        // Replace OwnerId with Owner Name
        for (SObject sob : leads) {
            Lead l = (Lead) sob;
            if (l.Owner != null) {
                l.put('OwnerId', l.Owner.Name);
            }
        }

        return new LeadImportResponse(leads, totalCount);

    } catch (Exception e) {
        throw new AuraHandledException(e.getMessage());
    }
}

    // added wrapper for the record count 
    public class LeadImportResponse {
        @AuraEnabled public List<SObject> records;
        @AuraEnabled public Integer totalCount;

        public LeadImportResponse(List<SObject> records, Integer totalCount) {
            this.records = records;
            this.totalCount = totalCount;
        }
    }
    @AuraEnabled
    public static Integer getTotalLeadCount(String filtersJSON) {   

        try {

            String whereClause = ' WHERE IsConverted = false ';
            System.debug('FILTERS RECEIVED::::732 ' + filtersJSON);

            if (String.isNotBlank(filtersJSON)) {

                Map<String, Object> filters =
                    (Map<String, Object>) JSON.deserializeUntyped(filtersJSON);

                /* ---------------- OWNER ---------------- */
                if (filters.containsKey('owner')) {
                    Object ownerVal = filters.get('owner');
                    List<Object> ownerId = new List<Object>();
                    
                    // If it's already a list
                    if (ownerVal instanceof List<Object>) {
                        ownerId = (List<Object>) ownerVal;
                    }
                    // If it's a single string, wrap it into a list
                    else {
                        ownerId.add(ownerVal);
                    }
                    System.debug('ownerId::33::' + ownerId);
                    if (!ownerId.isEmpty() && ownerId != null) {
                        whereClause += ' AND OwnerId IN (' + buildInClause(ownerId) + ')';
                    }
                }

                /* ---------------- CATEGORY ---------------- */
                 if (filters.containsKey('categories')) {
                    List<Object> cats = (List<Object>) filters.get('categories');
                    if (!cats.isEmpty()) {
                        System.debug('cats:::53::::: '+ cats);
                        whereClause += ' AND Industry IN ('+ buildInClause(cats) +')';
                    }
                } 

                /* ---------------- FUNDING ---------------- */
              if (filters.containsKey('funding')) {
                    Map<String, Object> funding = (Map<String, Object>) filters.get('funding');
                    if (funding != null && funding.containsKey('stages')) {
                        List<Object> stages = (List<Object>) funding.get('stages');
                        if (!stages.isEmpty()) {
                            whereClause += ' AND Funding_Stage__c IN (' + buildInClause(stages) + ')';
                        }
                    }
                }

                /* ---------------- TECHNOLOGIES (Multi Picklist) ---------------- */
                if (filters.containsKey('technologies')) {
                    List<Object> techs = (List<Object>) filters.get('technologies');
                    if (!techs.isEmpty()) {
                        whereClause += ' AND Technology__c INCLUDES (' + buildInClause(techs) + ')';
                    }
                }

                /* ---------------- COMPANY ---------------- */

        if (filters != null && filters.containsKey('company')) {

                        Map<String, Object> comp = (Map<String, Object>) filters.get('company');

                        if (comp != null && comp.containsKey('location')) {

                            Map<String, Object> locationMap =
                                (Map<String, Object>) comp.get('location');

                            if (locationMap != null) {

                                // Country filter
                                if (locationMap.containsKey('country') &&
                                    String.isNotBlank(String.valueOf(locationMap.get('country')))) {

                                    whereClause += ' AND Country = \'' +
                                        String.escapeSingleQuotes(String.valueOf(locationMap.get('country'))) +
                                        '\'';
                                }

                                // Region filter
                                if (locationMap.containsKey('region') &&
                                    String.isNotBlank(String.valueOf(locationMap.get('region'))) &&
                                    String.valueOf(locationMap.get('region')).toLowerCase() != 'all') {

                                    whereClause += ' AND Region__c = \'' +
                                        String.escapeSingleQuotes(String.valueOf(locationMap.get('region'))) +
                                        '\'';
                                }

                                // States filter (IN clause)
                                if (locationMap.containsKey('states') &&
                                    locationMap.get('states') != null) {

                                    List<Object> states =
                                        (List<Object>) locationMap.get('states');

                                    if (!states.isEmpty()) {
                                        whereClause += ' AND State IN (' +
                                            buildInClause(states) +
                                            ')';
                                    }
                                }
                            }
                        }
                    }


                /* ---------------- PEOPLE ---------------- */
               if (filters.containsKey('people')) {
                    Map<String, Object> ppl = (Map<String, Object>) filters.get('people');
                    if (ppl != null) {
                        if (ppl.containsKey('title') && String.valueOf(ppl.get('title')) != '') {
                            whereClause += ' AND Title LIKE \'%' + String.escapeSingleQuotes(String.valueOf(ppl.get('title'))) + '%\'';
                        }
                          // 🔹 Filter by Lead Name
                        if (ppl.containsKey('name') && String.isNotBlank(String.valueOf(ppl.get('name')))) {
                            whereClause += ' AND Name LIKE \'%' +
                                String.escapeSingleQuotes(String.valueOf(ppl.get('name'))) + '%\'';
                        }
                        if (ppl.containsKey('department') && String.valueOf(ppl.get('department')) != '') {
                            whereClause += ' AND Department__c LIKE \'%' + String.escapeSingleQuotes(String.valueOf(ppl.get('department'))) + '%\'';
                        }
                    }
                }
                /* ---------------- DATE FILTER ---------------- */
              if (filters != null && filters.containsKey('date')) {

    Map<String, Object> dateMap = (Map<String, Object>) filters.get('date');

    if (dateMap != null && dateMap.containsKey('type')) {

        String type = (String) dateMap.get('type');

        // Handle standard date filters using SOQL Date Literals (BEST PRACTICE)
        if (type == 'TODAY') {
            whereClause += ' AND CreatedDate = TODAY';

        } else if (type == 'YESTERDAY') {
            whereClause += ' AND CreatedDate = YESTERDAY';

        } else if (type == 'LAST_WEEK') {
            whereClause += ' AND CreatedDate = LAST_WEEK';

        } else if (type == 'THIS_WEEK') {
            whereClause += ' AND CreatedDate = THIS_WEEK';

        } else if (type == 'THIS_MONTH') {
            whereClause += ' AND CreatedDate = THIS_MONTH';

        } else if (type == 'LAST_MONTH') {
            whereClause += ' AND CreatedDate = LAST_MONTH';

        } else if (type == 'THIS_YEAR') {
            whereClause += ' AND CreatedDate = THIS_YEAR';

        } else if (type == 'LAST_YEAR') {
            whereClause += ' AND CreatedDate = LAST_YEAR';

        }
        // CUSTOM RANGE (uses UI provided from/to)
        else if (type == 'CUSTOM') {
			system.debug('enter in custom ');
            String fromDateStr = (String) dateMap.get('from');
            String toDateStr   = (String) dateMap.get('to');

            if (String.isNotBlank(fromDateStr) && String.isNotBlank(toDateStr)) {

                Date fromDate = Date.valueOf(fromDateStr);
                Date toDate   = Date.valueOf(toDateStr);

                // Use GMT to avoid timezone issues
                Datetime fromDateTime = Datetime.newInstanceGmt(
                    fromDate.year(), fromDate.month(), fromDate.day(),
                    0, 0, 0
                );

                Datetime toDateTime = Datetime.newInstanceGmt(
                    toDate.year(), toDate.month(), toDate.day(),
                    23, 59, 59
                );

                whereClause += ' AND CreatedDate >= :fromDateTime';
                whereClause += ' AND CreatedDate <= :toDateTime';
            }
        }
    }
}

                
            }

            String countQuery = 'SELECT COUNT() FROM Lead ' + whereClause;

            System.debug('COUNT QUERY: ' + countQuery);

            return Database.countQuery(countQuery);

        } catch (Exception e) {

            GenericErrorLog.logException(
                GlobalConstants.ClassNameLeadController,
                'getTotalLeadCount',
                GlobalConstants.ErrorHigh,
                e,
                null
            );

            return 0;
        }
    }


    @AuraEnabled
    public static void deleteLeads(List<Id> deletedIds) {
        try {
            List<Lead> leadsToDelete = [
                SELECT Id
                FROM Lead
                WHERE Id IN :deletedIds
            ];
            Database.delete(leadsToDelete);
        } catch (DmlException e) {
            throw new AuraHandledException(
                'Unable to delete Lead(s): ' + e.getDmlMessage(0)
            );
        }
    }

    @AuraEnabled(cacheable=true)
    public static Lead getLeadAIData(Id leadId) {
        return [
            SELECT
                Id,
                Description,
                Next__c,
                Missing_Parameters__c,
                Conversion_Strategy__c,
                Lead_Category__c
            FROM Lead
            WHERE Id = :leadId
            LIMIT 1
        ];
    }

    @AuraEnabled(cacheable=true)
    public static Id startExportBatch(String fieldSetName, String filtersJSON, String selectedFieldsJSON) {
        System.debug('fieldSetName  '+fieldSetName);
        System.debug('filtersJSON  '+filtersJSON);
        System.debug('selectedFieldsJSON  '+selectedFieldsJSON);
        
        
        LeadExportBatch batch = new LeadExportBatch(fieldSetName, filtersJSON, selectedFieldsJSON);
        return Database.executeBatch(batch, 2000);
    }
}