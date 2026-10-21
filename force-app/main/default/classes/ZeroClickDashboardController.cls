/**
* @File Name : ZeroClickDashboardController.cls
* @Description :
* @Author :
* @Last Modified By :
* @Last Modified On : November 3, 2025
* @Modification Log :
*==============================================================================
* Ver | Date | Author | Modification
*==============================================================================
* 1.0 | November 3, 2025 |   | Initial Version
**/

public with sharing class ZeroClickDashboardController {
	@AuraEnabled(cacheable=true)
    public static List<Lead> fetchLeads(String searchKey) {
        String key = '%' + searchKey + '%';
        return [ SELECT Id, Name, Company, Email, Status, Phone, Title FROM Lead WHERE Name LIKE :key OR Company LIKE :key OR Email LIKE :key LIMIT 50];
    }

    @AuraEnabled(cacheable=true)
    public static List<Map<String, String>> getFieldSetColumns(String fieldSetName) {
        List<Map<String, String>> fieldInfoList = new List<Map<String, String>>();
        Schema.DescribeSObjectResult objDesc = Lead.SObjectType.getDescribe();
        Map<String, Schema.FieldSet> fsMap = objDesc.fieldSets.getMap();

        if (fsMap.containsKey(fieldSetName)) {
            Schema.FieldSet fieldSet = fsMap.get(fieldSetName);
            for (Schema.FieldSetMember f : fieldSet.getFields()) {
                Schema.DescribeFieldResult fieldDesc = Lead.SObjectType
                    .getDescribe()
                    .fields
                    .getMap()
                    .get(f.getFieldPath())
                    .getDescribe();

                fieldInfoList.add(new Map<String, String>{
                    'label' => fieldDesc.getLabel(),
                    'fieldName' => f.getFieldPath(),
                    'type' => fieldDesc.getType().name().toLowerCase()
                });
            }
        }
     
        return fieldInfoList;
    }
}