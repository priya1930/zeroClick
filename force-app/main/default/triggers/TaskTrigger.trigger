trigger TaskTrigger on Task (
    after insert,
    after update,
    after delete,
    after undelete
) {

    if(Trigger.isInsert && Trigger.isAfter){
        IntegrationSyncService.handleInsert('Task', Trigger.new);
    }

    if(Trigger.isUpdate && Trigger.isAfter){
        IntegrationSyncService.handleUpdate('Task', Trigger.new, Trigger.oldMap);
    }

    if(Trigger.isDelete && Trigger.isAfter){
        IntegrationSyncService.handleDelete('Task', Trigger.old);
    }

    if(Trigger.isUndelete && Trigger.isAfter){
        IntegrationSyncService.handleUndelete('Task', Trigger.new);
    }

}