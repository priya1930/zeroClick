trigger OpportunityTrigger on Opportunity (
    after insert,
    after update,
    after delete,
    after undelete
) {

    if(Trigger.isInsert && Trigger.isAfter){
        IntegrationSyncService.handleInsert('Opportunity', Trigger.new);
    }

    if(Trigger.isUpdate && Trigger.isAfter){
        IntegrationSyncService.handleUpdate('Opportunity', Trigger.new, Trigger.oldMap);
    }

    if(Trigger.isDelete && Trigger.isAfter){
        IntegrationSyncService.handleDelete('Opportunity', Trigger.old);
    }

    if(Trigger.isUndelete && Trigger.isAfter){
        IntegrationSyncService.handleUndelete('Opportunity', Trigger.new);
    }

}