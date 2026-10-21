/**
 * Empties the Recycle Bin for the given objects, 9,000 records per run, chaining itself until done.
 * Records that were already purged are skipped (emptyRecycleBin reports them as failures).
 * Start: System.enqueueJob(new RecycleBinPurgeJob(new List<String>{ 'Lead' }));
 */
public class RecycleBinPurgeJob implements Queueable {
    private static final Integer CHUNK = 9000;
    private final List<String> objects;
    private final Integer idx;
    private final Id lastId;
    private final Integer emptied;

    public RecycleBinPurgeJob(List<String> objects) {
        this(objects, 0, null, 0);
    }

    private RecycleBinPurgeJob(List<String> objects, Integer idx, Id lastId, Integer emptied) {
        this.objects = objects;
        this.idx = idx;
        this.lastId = lastId;
        this.emptied = emptied;
    }

    public void execute(QueueableContext ctx) {
        if (idx >= objects.size()) {
            System.debug('[RecycleBinPurgeJob] done, emptied ' + emptied);
            return;
        }
        Id cursor = lastId;
        String q = 'SELECT Id FROM ' + String.escapeSingleQuotes(objects[idx]) + ' WHERE IsDeleted = true'
            + (cursor == null ? '' : ' AND Id > :cursor') + ' ORDER BY Id LIMIT ' + CHUNK + ' ALL ROWS';
        List<SObject> rows = Database.query(q);
        if (rows.isEmpty()) {
            System.enqueueJob(new RecycleBinPurgeJob(objects, idx + 1, null, emptied));
            return;
        }
        Integer ok = 0;
        for (Database.EmptyRecycleBinResult r : Database.emptyRecycleBin(rows)) {
            if (r.isSuccess()) {
                ok++;
            }
        }
        System.debug('[RecycleBinPurgeJob] ' + objects[idx] + ': emptied ' + ok + ' of ' + rows.size());
        System.enqueueJob(new RecycleBinPurgeJob(objects, idx, rows[rows.size() - 1].Id, emptied + ok));
    }
}