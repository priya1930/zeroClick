/**
 * @description  : Scheduler class to trigger the GenerateMonthlySalaryBatch only on the last day of each month. Ensures salary records 
				   are created monthly for active employees.
 * @author       : Shrawan Kumar
 * @createdDate  : 16-06-2025
 */

global class GenerateMonthlySalaryScheduler implements Schedulable {

    // Executes the batch only on the last day of the current month
    global void execute(SchedulableContext sc) {
        Date today = Date.today();

        // Calculate the number of days in the current month
        Integer lastDay = Date.daysInMonth(today.year(), today.month());

        // Construct the last date of the current month
        Date lastDayOfMonth = Date.newInstance(today.year(), today.month(), lastDay);

        // Run the batch only if today is the last day of the month
        if (today == lastDayOfMonth) {
            Database.executeBatch(new GenerateMonthlySalaryBatch(), 50);
        }
    }
}