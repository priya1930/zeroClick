@isTest
public class TestDataFactory{
    
    @isTest
    public static void setupCustomSettingTestData1(){
        
        Integration_Status__c cs = new Integration_Status__c(Name ='hubspot', 
                                                             Is_Connected__c =true, 
                                                             Access_Token__c='asdfghjkl',
                                                             Refresh_Token__c = 'refresh-asdfghjkl'
                                                            );
    	insert cs;
        } 
    
     @isTest
    public static void setupCustomSettingTestData2(){
        
        Integration_Status__c new_cs = new Integration_Status__c(Name ='monday', 
                                                             Is_Connected__c =true, 
                                                             Access_Token__c='qwertyuiop'
                                                            );
    	insert new_cs;
        } 
    @isTest
    public static void setupCustomSettingTestData3(){
        
        Integration_Status__c new_cs = new Integration_Status__c(Name ='zoho', 
                                                             Is_Connected__c =true, 
                                                             Access_Token__c='zxcvbnm'
                                                            );
    	insert new_cs;
        } 
    
        @isTest
        public static void setupCustomSettingTestData4(){
            
            Integration_Status__c cs = new Integration_Status__c(Name ='unknown_crm', 
                                                                 Is_Connected__c =true, 
                                                                 Access_Token__c='randomwords'
                                                                );
            insert cs;
        }      
}