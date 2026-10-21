public class CSVLeadInsertJob implements Queueable {

    private List<Lead> leadList;

    public CSVLeadInsertJob(List<Lead> leads) {
        this.leadList = leads;
    }

    public void execute(QueueableContext context) {

        System.debug('🚀 CSV Lead Import Started. Total Records: ' + leadList.size());

        if (leadList == null || leadList.isEmpty()) {
            System.debug('⚠️ No leads to insert. Exiting job.');
            return;
        }

        List<List<Lead>> batches = chunkList(leadList, 200);

        for (List<Lead> batch : batches) {
            try {
                System.debug('📦 Processing batch of size: ' + batch.size());

                List<Database.SaveResult> results = Database.insert(batch, false);

                for (Integer i = 0; i < results.size(); i++) {
                    if (!results[i].isSuccess()) {
                        for (Database.Error err : results[i].getErrors()) {
                            System.debug('❌ Lead Insert Error (Row ' + i + '): ' + err.getMessage());
                        }
                    }
                }

            } catch (Exception ex) {
                System.debug('💥 Batch Exception: ' + ex.getMessage());
            }
        }

        System.debug('✅ CSV Lead Import Completed.');
    }

    // ✅ FIXED: Apex-compatible chunking
    private List<List<Lead>> chunkList(List<Lead> fullList, Integer size) {
        List<List<Lead>> finalChunks = new List<List<Lead>>();

        Integer total = fullList.size();

        for (Integer i = 0; i < total; i += size) {
            List<Lead> batch = new List<Lead>();

            for (Integer j = i; j < Math.min(i + size, total); j++) {
                batch.add(fullList[j]);
            }

            finalChunks.add(batch);
        }

        return finalChunks;
    }

    @AuraEnabled
    public static String startJob(List<Lead> csvLeads) {
        if (csvLeads == null || csvLeads.isEmpty()) {
            throw new AuraHandledException('No CSV data found to import.');
        }

        System.enqueueJob(new CSVLeadInsertJob(csvLeads));

        return 'Lead Import Started Successfully';
    }
}