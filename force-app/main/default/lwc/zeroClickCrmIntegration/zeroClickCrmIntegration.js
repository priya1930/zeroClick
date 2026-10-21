import { LightningElement, track, api } from 'lwc';
import getAllowedObjects from '@salesforce/apex/ZeroClickCrmIntegrationHandler.getAllowedObjects';
import getSalesforceFieldsWithTypes from '@salesforce/apex/ZeroClickCrmIntegrationHandler.getSalesforceFieldsWithTypes';
import getCrmFieldsWithTypes from '@salesforce/apex/ZeroClickCrmIntegrationHandler.getCrmFieldsWithTypes';
import saveMappings from '@salesforce/apex/ZeroClickCrmIntegrationHandler.saveMappings';
import deleteMapping from '@salesforce/apex/ZeroClickCrmIntegrationHandler.deleteMapping';
import predictSync from '@salesforce/apex/LLMPredictionService.predictSync';
import getMappings from '@salesforce/apex/ZeroClickCrmIntegrationHandler.getMappings';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class ZeroClickCrmIntegration extends LightningElement {

    @track _crmType = 'HubSpot';

    lastSyncResponse = '{"status":"error","message":"Portal 244721221 cannot create another CONTACT. It has exceeded the limit of 1000 ","correlationId":"019d3f50-5d28-7018-a16c-db3470d5f4e5","category":"PAYMENT_REQUIRED"}';

    hasLoadedMappings = false;
    @track serverMappings = null;
    @track sfLoaded = false;
    @track crmLoaded = false;

    @api
    set crmType(value) {
        this._crmType = value || 'HubSpot';
        this.loadCrmObjects();
    }
    get crmType() {
        return this._crmType;
    }

    crmConfigs = {
        HubSpot: {
            label: 'HubSpot',
            short: 'H',
            color: '#ff7a59',
            isBeta: true,
            description: 'Marketing, sales, and service software.'
        },
        Zoho: {
            label: 'Zoho CRM',
            short: 'Z',
            color: '#e42527',
            isBeta: false,
            description: 'CRM for sales, marketing, and support.'
        },
        Monday: {
            label: 'Monday CRM',
            short: 'M',
            color: '#6c6cff',
            isBeta: false,
            description: 'Visual CRM for pipelines and deals.'
        }
    };

    get crm() {
        const key = Object.keys(this.crmConfigs)
            .find(k => k.toLowerCase() === (this._crmType || '').toLowerCase());
        const config = this.crmConfigs[key];
        if (!config) {
            return { label: this._crmType || '', short: '', description: '', iconStyle: '', isBeta: false };
        }
        return { ...config, iconStyle: config.color ? `background:${config.color}` : '' };
    }

    @track activeTab = 'settings';
    @track crmObjects = [];

    @track objectSyncOptions = [
        { label: 'Lead', value: 'Lead', checked: true },
        { label: 'Contact', value: 'Contact', checked: true },
        { label: 'Opportunity', value: 'Opportunity', checked: false },
        { label: 'Account', value: 'Account', checked: false },
        { label: 'Task', value: 'Task', checked: false }
    ];

    @track sfFields = [];
    @track crmFields = [];
    @track sfFieldTypes = {};
    @track crmFieldTypes = {};

    @track selectedSfObject = '';
    @track selectedCrmObject = '';

    @track mappings = [];

    get isSettings() { return this.activeTab === 'settings'; }
    get isMapping() { return this.activeTab === 'mapping'; }

    get settingsTabClass() { return `tab ${this.isSettings ? 'active' : ''}`; }
    get mappingTabClass() { return `tab ${this.isMapping ? 'active' : ''}`; }

    get sfObjects() {
        return this.objectSyncOptions.filter(o => o.checked).map(o => o.value);
    }

    get showFieldMapping() {
        return this.selectedSfObject && this.selectedCrmObject;
    }

    get hasMappings() { return this.mappings.length > 0; }

    get hasErrors() { return this.mappings.some(m => m.hasError); }

    //NEW: Any row currently being edited (not yet saved)
    get hasUnsavedRows() {
        return this.mappings.some(m => !m.isSaved);
    }

    handleTab(event) { this.activeTab = event.target.dataset.tab; }

    handleSelectAll() {
        this.objectSyncOptions = this.objectSyncOptions.map(o => ({ ...o, checked: true }));
    }

    handleClearAll() {
        this.objectSyncOptions = this.objectSyncOptions.map(o => ({ ...o, checked: false }));
    }

    handleObjectSyncChange(event) {
        const val = event.target.dataset.value;
        const isChecked = event.target.checked;
        this.objectSyncOptions = this.objectSyncOptions.map(o =>
            o.value === val ? { ...o, checked: isChecked } : o
        );
    }

    loadCrmObjects() {
        if (!this._crmType) return;
        getAllowedObjects({ crmType: this._crmType })
            .then(result => { this.crmObjects = result || []; })
            .catch(() => { this.crmObjects = []; });
    }

    tryHydrateMappings() {
        if (!this.serverMappings || !this.sfLoaded || !this.crmLoaded) return;
        this.loadExistingMappings(this.serverMappings);
        this.serverMappings = null;
    }

    get sfObjectOptions() {
        return this.objectSyncOptions
            .filter(o => o.checked)
            .map(o => ({
                label: o.value,
                value: o.value,
                selected: o.value === this.selectedSfObject
            }));
    }

    get crmObjectOptions() {
        return this.crmObjects.map(o => ({
            label: o,
            value: o,
            selected: o === this.selectedCrmObject
        }));
    }

    loadFields(type, objectName) {
        if (!objectName) return;
        const apexMethod = type === 'sf' ? getSalesforceFieldsWithTypes : getCrmFieldsWithTypes;
        const params = type === 'sf' ? { objectApiName: objectName } : { crmType: this._crmType, objectName };

        apexMethod(params).then(result => {
            if (type === 'sf') {
                this.sfFields = Object.keys(result || {});
                this.sfFieldTypes = result || {};
            } else {
                this.crmFields = Object.keys(result || {});
                this.crmFieldTypes = result || {};
            }
            this.updateFieldOptions();
        });
    }

    loadExistingMappings(existingMappings) {
        if (!existingMappings || !this.sfFields.length || !this.crmFields.length) return;

        this.mappings = existingMappings.map(m => {
            const sfType = this.sfFieldTypes[m.sfField] || '';
            const crmType = this.crmFieldTypes[m.crmField] || '';
            return {
                id: Date.now() + Math.random(),
                sfField: m.sfField,
                crmField: m.crmField,
                sfType,
                crmType,
                sfDisplayType: this.normalizeType(sfType, 'sf'),
                crmDisplayType: this.normalizeType(crmType, 'crm'),
                hasError: false,
                errorMessage: '',
                rowClass: 'mapping-row',
                sfOptions: [],
                crmOptions: [],
                isSaved: true,       // ✅ from server = saved
                isEditing: false     // ✅ not in edit mode
            };
        });

        this.updateFieldOptions();
    }

    handleSalesforceObject(event) {
        const newVal = event.target.value;
        if (newVal === this.selectedSfObject) return; // ✅ no-op if same value
        this.selectedSfObject = newVal;
        this.mappings = [];
        this.hasLoadedMappings = false;
        this.deletedMappings = [];
        this.tryLoadMappings();
        this.loadFields('sf', this.selectedSfObject);
    }

    handleCrmObject(event) {
        const newVal = event.target.value;
        if (newVal === this.selectedCrmObject) return; // ✅ no-op if same value
        this.selectedCrmObject = newVal;
        this.mappings = [];
        this.hasLoadedMappings = false;
        this.deletedMappings = [];
        this.tryLoadMappings();
        this.loadFields('crm', this.selectedCrmObject);
    }

    tryLoadMappings() {
        if (!this.selectedSfObject || !this.selectedCrmObject || this.hasLoadedMappings) return;
        this.hasLoadedMappings = true;

        getMappings({
            provider: this._crmType,
            sfObject: this.selectedSfObject,
            crmObject: this.selectedCrmObject
        })
        .then(result => { this.buildMappingsFromServer(result); })
        .catch(() => { this.mappings = []; });
    }

    buildMappingsFromServer(serverMappings) {
        if (!serverMappings || !serverMappings.length) {
            this.mappings = [];
            return;
        }

        const rows = serverMappings.map(m => {
            const sfField = m.sfField || '';
            const crmField = m.crmField || '';
            const sfType = this.sfFieldTypes[sfField] || '';
            const crmType = this.crmFieldTypes[crmField] || '';

            return {
                id: Date.now() + Math.random(),
                sfField,
                crmField,
                sfType,
                crmType,
                sfDisplayType: sfType ? this.normalizeType(sfType, 'sf') : '',
                crmDisplayType: crmType ? this.normalizeType(crmType, 'crm') : '',
                hasError: false,
                errorMessage: '',
                rowClass: 'mapping-row',
                sfOptions: [],
                crmOptions: [],
                isSaved: true,       // ✅ from server = saved
                isEditing: false     // ✅ not in edit mode
            };
        });

        this.mappings = rows;
        this.updateFieldOptions();
    }

    createMappingRow() {
        return {
            id: Date.now() + Math.random(),
            sfField: '',
            crmField: '',
            sfType: '',
            crmType: '',
            hasError: false,
            errorMessage: '',
            rowClass: 'mapping-row',
            sfOptions: [],
            crmOptions: [],
            isSaved: false,      // ✅ new = not saved
            isEditing: true      // ✅ new row is in edit mode
        };
    }

    addMapping() {
        this.mappings = [...this.mappings, this.createMappingRow()];
        this.updateFieldOptions();
    }

    removeMapping(event) {
        const idx = parseInt(event.currentTarget.dataset.index, 10);
        this.mappings = this.mappings.filter((_, i) => i !== idx);
        this.updateFieldOptions();
    }

    // NEW: Toggle a saved row into edit mode
    handleEdit(event) {
        const idx = parseInt(event.currentTarget.dataset.index, 10);
        this.mappings = this.mappings.map((m, i) =>
            i === idx
                ? {
                    ...m,
                    isEditing: true,
                    isSaved: false,
                    originalSfField: m.sfField,   // ✅ remember old values
                    originalCrmField: m.crmField
                }
                : m
        );
        this.updateFieldOptions();
    }

    // ✅ NEW: Delete a saved mapping from backend then remove from UI
    handleDelete(event) {
        const idx = parseInt(event.currentTarget.dataset.index, 10);
        const row = this.mappings[idx];

        if (!row) return;

        // Unsaved new row — just remove from UI, no backend call needed
        if (!row.isSaved && !row.originalSfField) {
            this.mappings = this.mappings.filter((_, i) => i !== idx);
            this.updateFieldOptions();
            return;
        }

        // Saved row — delete from backend then remove from UI
        deleteMapping({
            provider: this._crmType,
            sfObject: this.selectedSfObject,
            crmObject: this.selectedCrmObject,
            sfField: row.sfField,
            crmField: row.crmField
        })
        .then(() => {
            this.mappings = this.mappings.filter((_, i) => i !== idx);
            this.updateFieldOptions();
            this.dispatchEvent(new ShowToastEvent({
                title: 'Deleted',
                message: 'Mapping removed successfully',
                variant: 'success'
            }));
        })
        .catch(() => {
            this.dispatchEvent(new ShowToastEvent({
                title: 'Error',
                message: 'Failed to delete mapping',
                variant: 'error'
            }));
        });
    }

    normalizeType(type, source) {
        if (!type) return '';
        const t = type.toLowerCase();
        const sfMap = {
            string: 'text', textarea: 'text', phone: 'text',
            email: 'text', url: 'text', picklist: 'text', reference: 'text',
            boolean: 'boolean', double: 'number', currency: 'number',
            percent: 'number', int: 'number', date: 'date', datetime: 'date'
        };
        const crmMap = {
            text: 'text', string: 'text', email: 'text', phone: 'text',
            status: 'text', dropdown: 'text', people: 'text', name: 'text',
            number: 'number', numeric: 'number', currency: 'number',
            boolean: 'boolean', checkbox: 'boolean', date: 'date', datetime: 'date'
        };
        return source === 'sf' ? (sfMap[t] || t) : (crmMap[t] || t);
    }

    handleFieldChange(event) {
        const index = event.target.dataset.index;
        const side = event.target.dataset.side;
        const value = event.target.value;
        const updated = [...this.mappings];
        const row = updated[index];
        if (!row) return;

        if (side === 'sf') {
            row.sfField = value;
            row.sfType = this.sfFieldTypes[value] || '';
            row.sfDisplayType = this.normalizeType(row.sfType, 'sf');
        } else {
            row.crmField = value;
            row.crmType = this.crmFieldTypes[value] || '';
            row.crmDisplayType = this.normalizeType(row.crmType, 'crm');
        }

        row.hasError = false;
        row.errorMessage = '';
        row.rowClass = 'mapping-row';

        if (row.sfField && row.crmField && row.sfType && row.crmType) {
            const sfNormalized = this.normalizeType(row.sfType, 'sf');
            const crmNormalized = this.normalizeType(row.crmType, 'crm');
            if (sfNormalized !== crmNormalized) {
                row.hasError = true;
                row.errorMessage = `Cannot map ${row.sfType} → ${row.crmType}.`;
                row.rowClass = 'mapping-row error';
            }
        }

        this.mappings = updated;
        this.updateFieldOptions();
    }

    updateFieldOptions() {
        const usedSf = this.mappings.map(m => m.sfField).filter(Boolean);
        const usedCrm = this.mappings.map(m => m.crmField).filter(Boolean);

        this.mappings = this.mappings.map(row => {
            let sfOptions = [...(this.sfFields || [])];
            let crmOptions = [...(this.crmFields || [])];

            if (row.sfField && !sfOptions.includes(row.sfField)) sfOptions = [row.sfField, ...sfOptions];
            if (row.crmField && !crmOptions.includes(row.crmField)) crmOptions = [row.crmField, ...crmOptions];

            sfOptions = sfOptions.filter(
                (f, i, arr) => f && (f === row.sfField || !usedSf.includes(f)) && arr.indexOf(f) === i
            );
            crmOptions = crmOptions.filter(
                (f, i, arr) => f && (f === row.crmField || !usedCrm.includes(f)) && arr.indexOf(f) === i
            );

            return {
                ...row,
                sfOptions: sfOptions.map(f => ({ label: f, value: f, selected: f === row.sfField })),
                crmOptions: crmOptions.map(f => ({ label: f, value: f, selected: f === row.crmField }))
            };
        });
    }

    handleSave() {
        if (this.hasErrors) return;

        const rowsToSave = this.mappings.filter(m => !m.isSaved && m.sfField && m.crmField);
        if (!rowsToSave.length) return;

        // ✅ For edited rows (have originalSfField), delete the old record first
        const deletePromises = rowsToSave
            .filter(m => m.originalSfField && m.originalCrmField)
            .map(m => deleteMapping({
                provider: this._crmType,
                sfObject: this.selectedSfObject,
                crmObject: this.selectedCrmObject,
                sfField: m.originalSfField,
                crmField: m.originalCrmField
            }));

        const cleanMappings = rowsToSave.map(m => ({
            sfField: m.sfField,
            crmField: m.crmField
        }));

        Promise.all(deletePromises)
            .then(() => predictSync({
                sfObject: this.selectedSfObject,
                crmObject: this.selectedCrmObject,
                mappings: cleanMappings,
                lastSyncResponse: JSON.stringify(this.lastSyncResponse || '')
            }))
            .then(prediction => {
                this.dispatchEvent(new ShowToastEvent({
                    title: prediction.status === 'warning' ? 'Warning' : 'Info',
                    message: prediction.message,
                    variant: prediction.status === 'warning' ? 'warning' : 'success'
                }));
                return saveMappings({
                    provider: this._crmType,
                    sfObject: this.selectedSfObject,
                    crmObject: this.selectedCrmObject,
                    mappings: cleanMappings
                });
            })
            .then(() => {
                // ✅ Mark saved and clear original field tracking
                this.mappings = this.mappings.map(m =>
                    !m.isSaved
                        ? { ...m, isSaved: true, isEditing: false, originalSfField: null, originalCrmField: null }
                        : m
                );
                this.dispatchEvent(new ShowToastEvent({
                    title: 'Success',
                    message: 'Mappings saved successfully',
                    variant: 'success'
                }));
            })
            .catch(() => {
                this.dispatchEvent(new ShowToastEvent({
                    title: 'Error',
                    message: 'Failed during prediction or save',
                    variant: 'error'
                }));
            });
    }

    handleDisconnect() {
        this.dispatchEvent(new CustomEvent('disconnect', {
            detail: { crmType: this.crmType }, bubbles: true, composed: true
        }));
    }

    handleBack() {
        this.dispatchEvent(new CustomEvent('back', {
            detail: { crmType: this.crmType }, bubbles: true, composed: true
        }));
    }

    handleReconnect() {
        this.dispatchEvent(new CustomEvent('reconnect', {
            detail: { crmType: this.crmType }, bubbles: true, composed: true
        }));
    }
}