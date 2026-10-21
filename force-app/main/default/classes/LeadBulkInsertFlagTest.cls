@IsTest
private class LeadBulkInsertFlagTest {

    @IsTest
    static void singleInsertIsNotBulk() {
        Lead l = new Lead(LastName = 'Single', Company = 'Acme');
        insert l;
        Assert.isFalse([SELECT Bulk_Inserted__c FROM Lead WHERE Id = :l.Id].Bulk_Inserted__c);
    }

    @IsTest
    static void multiInsertIsBulk() {
        List<Lead> leads = new List<Lead>();
        for (Integer i = 0; i < 3; i++) {
            leads.add(new Lead(LastName = 'Bulk ' + i, Company = 'Acme'));
        }
        insert leads;
        for (Lead l : [SELECT Bulk_Inserted__c FROM Lead WHERE Id IN :leads]) {
            Assert.isTrue(l.Bulk_Inserted__c);
        }
    }
}