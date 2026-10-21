/**************************************
* @Name              : SalaryTriggerHandler
* @Description       : Handles Salary Trigger Logic
* @Author            : Shrawan Kumar
* @Date              : 05-06-2025
***************************************/
public class SalaryTriggerHandler {
    
    /**
* Method Name  : processSalaries
* Description  : This method receives salary list and updates amount in words
*/
    public static void processSalaries(List<Salary__c> salaryList) {
        if(!salaryList.isEmpty()) {
            for (Salary__c sal : salaryList) {
                if (sal.Gross_Pay__c != null) {
                    Integer amount = (Integer)sal.Gross_Pay__c;
                    sal.Amount_In_Words__c	 = 'INR '+convertToWords(amount) + GlobalConstants.ONLY;
                } else {
                    sal.Amount_In_Words__c	 = null;
                }
            }
        }
    }
    
    /**
* Method Name  : convertToWords
* Description  : This method receives amount in Integer and converts amount in words
*/
    private static String convertToWords(Integer amount) {
        if (amount == 0) return GlobalConstants.ZERO;        
        String result = '';
        
        if (amount >= 1000) {
            result += convertToWords(amount / 1000) + GlobalConstants.THOUSAND;
            amount = Math.mod(amount, 1000);
        }
        
        if (amount >= 100) {
            result += GlobalConstants.BELOW_TWENTY[amount / 100] + GlobalConstants.HUNDRED;
            amount = Math.mod(amount, 100);
        }
        
        if (amount >= 20) {
            result += GlobalConstants.TENS[amount / 10] + ' ';
            amount = Math.mod(amount, 10);
        }
        
        if (amount > 0) {
            result += GlobalConstants.BELOW_TWENTY[amount] + ' ';
        }
        
        return result.trim();
    }
}