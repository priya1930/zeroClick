trigger LeadCountryRegionTrigger on Lead ( before insert, before update, after insert, after update, after delete,after undelete){ 
    if(trigger.isBefore) {
        if(trigger.isInsert || trigger.isUpdate) {
            LeadCountryRegionHandler.updateRegion(Trigger.new, Trigger.oldMap);
        }
    }
    
/*    if(trigger.isAfter) {
        if(trigger.isInsert || trigger.isUpdate) {
            System.enqueueJob(new HubSpotDataSync(Trigger.new));
        }
    }
        if(trigger.isUpdate) {
            System.enqueueJob(new HubSpotDataSync(Trigger.new));
        }*/
    
    if(Trigger.isInsert && Trigger.isAfter){
        IntegrationSyncService.handleInsert('Lead', Trigger.new);
    }

    if(Trigger.isUpdate && Trigger.isAfter){
        IntegrationSyncService.handleUpdate('Lead', Trigger.new, Trigger.oldMap);
    }

    if(Trigger.isDelete && Trigger.isAfter){
        IntegrationSyncService.handleDelete('Lead', Trigger.old);
    }

    if(Trigger.isUndelete && Trigger.isAfter){
        IntegrationSyncService.handleUndelete('Lead', Trigger.new);
    }
}