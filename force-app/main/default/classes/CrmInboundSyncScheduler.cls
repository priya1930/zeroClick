/**
 * Schedules CrmInboundSyncService (CRM -> Salesforce lead pull).
 *
 *   CrmInboundSyncScheduler.scheduleEvery15Minutes();  // start (4 hourly jobs: :00, :15, :30, :45)
 *   CrmInboundSyncScheduler.runNow();                   // one pull now
 *   CrmInboundSyncScheduler.unschedule();               // stop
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

    /** Replaces any existing schedule with a pull every 15 minutes. Returns the scheduled job ids. */
    public static List<Id> scheduleEvery15Minutes() {
        unschedule();
        List<Id> ids = new List<Id>();
        for (Integer minute : new List<Integer>{ 0, 15, 30, 45 }) {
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
