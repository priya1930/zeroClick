trigger ContactTrigger on Contact (
    after insert,
    after update,
    after delete,
    after undelete
) {

    if(Trigger.isInsert && Trigger.isAfter){
        IntegrationSyncService.handleInsert('Contact', Trigger.new);
    }

    if(Trigger.isUpdate && Trigger.isAfter){
        IntegrationSyncService.handleUpdate('Contact', Trigger.new, Trigger.oldMap);
    }

    if(Trigger.isDelete && Trigger.isAfter){
        IntegrationSyncService.handleDelete('Contact', Trigger.old);
    }

    if(Trigger.isUndelete && Trigger.isAfter){
        IntegrationSyncService.handleUndelete('Contact', Trigger.new);
    }

}