/**************************************
* @Name              : GenericDMLHelper
* @Description       : This class handles generic DML operations.
* @Author            : Yamini Sharma
* @Date              : 05-06-2025
***************************************/

public class GenericDMLHelper {
    
    /**
    * Method Name  : insertsObjectList
    * Description  : This method receives appropriate data and inserts sObject records based on that
    */    
    public static void insertsObjectList(List<sObject> lstSobjectToInsert, String className, String methodName) {
        if (!lstSobjectToInsert.isEmpty() && lstSobjectToInsert.size() > 0) {
            Schema.DescribeSObjectResult objectDescribe = lstSobjectToInsert.get(0).getSObjectType().getDescribe();
            string objectName = objectDescribe.getName();
            
            if (objectDescribe.isCreateable()) {
                Database.SaveResult[] srList = Database.insert(lstSobjectToInsert, false);
            } 
        }        
    }
	
     /**
    * Method Name  : upsertSobjectList
    * Description  : This method receives appropriate data and upserts sObject records based on that
    */
    public static void upsertSobjectList(List<sObject> lstSobjectToUpsert, String className, String methodName) {
         if (!lstSobjectToUpsert.isEmpty() && lstSobjectToUpsert.size() > 0) {
            Schema.DescribeSObjectResult objectDescribe = lstSobjectToUpsert.get(0).getSObjectType().getDescribe();
            string objectName = objectDescribe.getName();
             
            if (objectDescribe.isCreateable() || objectDescribe.isUpdateable()) {
                Database.UpsertResult[] srList = Database.upsert(lstSobjectToUpsert, false);
            } 
        }        
    }
    
}