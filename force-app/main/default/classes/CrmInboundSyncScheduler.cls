/**
 * Schedules CrmInboundSyncService (CRM -> Salesforce lead pull).
 *
 *   CrmInboundSyncScheduler.scheduleEvery5Minutes();   // start (12 hourly jobs: :00, :05 ... :55)
 *   CrmInboundSyncScheduler.scheduleEvery15Minutes();  // or every 15 minutes (4 jobs)
 *   CrmInboundSyncScheduler.runNow();                   // one pull now
 *   CrmInboundSyncScheduler.unschedule();               // stop
 *
 * Salesforce cron runs at most once an hour per job, so "every N minutes" is one job per slot.
 * Scheduling again replaces the current schedule.
 *
 * The jobs run as the user who scheduled them, so schedule them as an admin who can create Leads.
 */
public with sharing class CrmInboundSyncScheduler implements Schedulable {

    public static final String JOB_NAME = 'ZeroClick CRM Inbound Sync';

    public void execute(SchedulableContext context) {
        runNow();
    }

    /** Starts one pull now; returns the job id (null when the job limit is reached). */
    public static Id runNow() {
        if (Limits.getQueueableJobs() >= Limits.getLimitQueueableJobs()) return null;
        return System.enqueueJob(new CrmInboundSyncService());
    }

    /** Replaces any existing schedule with a pull every 5 minutes. Returns the scheduled job ids. */
    public static List<Id> scheduleEvery5Minutes() {
        return scheduleEvery(5);
    }

    /** Replaces any existing schedule with a pull every 15 minutes. Returns the scheduled job ids. */
    public static List<Id> scheduleEvery15Minutes() {
        return scheduleEvery(15);
    }

    /** One job per slot in the hour (the interval must divide 60, e.g. 5, 10, 15, 30). */
    @TestVisible
    private static List<Id> scheduleEvery(Integer intervalMinutes) {
        if (intervalMinutes == null || intervalMinutes < 1 || Math.mod(60, intervalMinutes) != 0) {
            throw new IllegalArgumentException('The interval must divide 60 (e.g. 5, 10, 15, 30): ' + intervalMinutes);
        }
        unschedule();
        List<Id> ids = new List<Id>();
        for (Integer minute = 0; minute < 60; minute += intervalMinutes) {
            String suffix = minute < 10 ? ':0' + minute : ':' + minute;
            ids.add(System.schedule(JOB_NAME + ' ' + suffix, '0 ' + minute + ' * * * ?', new CrmInboundSyncScheduler()));
        }
        return ids;
    }


    /** Stops the scheduled pulls. */
    public static Integer unschedule() {
        String pattern = JOB_NAME + '%';
        Integer count = 0;
        for (CronTrigger job : [SELECT Id FROM CronTrigger WHERE CronJobDetail.Name LIKE :pattern]) {
            System.abortJob(job.Id);
            count++;
        }
        return count;
    }
}
