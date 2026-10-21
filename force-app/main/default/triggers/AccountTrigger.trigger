trigger AccountTrigger on Account (
    after insert,
    after update,
    after delete,
    after undelete
) {

    if(Trigger.isInsert && Trigger.isAfter){
        IntegrationSyncService.handleInsert('Account', Trigger.new);
    }

    if(Trigger.isUpdate && Trigger.isAfter){
        IntegrationSyncService.handleUpdate('Account', Trigger.new, Trigger.oldMap);
    }

    if(Trigger.isDelete && Trigger.isAfter){
        IntegrationSyncService.handleDelete('Account', Trigger.old);
    }

    if(Trigger.isUndelete && Trigger.isAfter){
        IntegrationSyncService.handleUndelete('Account', Trigger.new);
    }

}