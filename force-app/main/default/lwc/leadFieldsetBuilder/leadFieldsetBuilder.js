import { LightningElement, track } from 'lwc';
import getLeadFieldSetFields from '@salesforce/apex/LeadController.getLeadFieldSetFields';
import saveSelectedFields from '@salesforce/apex/MetadataUtil.saveSelectedFields';
import getSavedSelectedFields from '@salesforce/apex/LeadController.getSavedSelectedFields';
import userId from '@salesforce/user/Id';


import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class LeadFieldsetBuilder extends LightningElement {
    @track availableFields = [];
    @track selectedFields = ['Name', 'Company']; 
    MAX_FIELDS = 10;
    @track isInitialLoading = true;

    draggedField = null;
    allFieldsMap = {};
    previousLength;
    @track disabled = true;
    
    get displaySelectedFields() {   
        return this.selectedFields.map(apiName => {
            const fixed = ['Name', 'Company'].includes(apiName);
            return {
                apiName,                                 
                label: this.allFieldsMap[apiName]?.label || apiName,
                fixed,
                draggable: !fixed,
                className: fixed ? 'field-item fixed' : 'field-item'
            };
        });
    }

    connectedCallback() {
        this.isInitialLoading = true;
        this.loadSavedFields();
    }
  
    loadSavedFields() {
        getSavedSelectedFields({ userId: userId })
            .then(jsonStr => {
                if (jsonStr) {
                    try {
                        const stored = JSON.parse(jsonStr);

                        // Ensure valid and not empty
                        if (Array.isArray(stored) && stored.length > 0) {
                            this.selectedFields = stored.map(f => f.apiName);
                        } else {
                            this.selectedFields = ['Name', 'Company']; // fallback for new user
                        }

                    } catch (e) {
                        console.error('JSON parse error', e);
                        this.selectedFields = ['Name', 'Company'];
                    }
                } else {
                    // NEW USER → DEFAULT FIELDS
                    this.selectedFields = ['Name', 'Company'];
                }

                this.loadFieldSetFields();
            })
            .catch(error => {
                console.error('Error loading saved fields:', error);
                this.selectedFields = ['Name', 'Company'];  // ensure fallback
                this.loadFieldSetFields();
            });
    }
    
    loadFieldSetFields() {  
        getLeadFieldSetFields({ fieldSetName: 'zeroClickDashboardFields' })
            .then(result => {
                this.allFieldsMap = result.reduce((acc, f) => {
                    acc[f.apiName] = { label: f.label };
                    return acc;
                }, {});

                this.availableFields = result
                    .filter(f => !this.selectedFields.includes(f.apiName))
                    .map(f => ({ apiName: f.apiName, label: f.label }));
            })
            .catch(error => {
                console.error('Error fetching fields:', error);
            })
            .finally(() => {
                this.isInitialLoading = false;
            });
    }

    // ---------------- DRAG -------------------
    handleDragStart(event) {
        this.draggedField = event.currentTarget.dataset.name;
    }

    handleDragOver(event) {
        event.preventDefault();
    }

    handleDropToSelected(event) {
        event.preventDefault();
        const fieldName = this.draggedField;

        if (!fieldName || this.selectedFields.includes(fieldName)) return;

        //  MAX 10 VALIDATION
        if (this.selectedFields.length >= this.MAX_FIELDS) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Limit Reached',
                    message: 'You can select a maximum of 10 fields.',
                    variant: 'error'
                })
            );
            this.draggedField = null;
            return;
        }

        this.selectedFields = [...this.selectedFields, fieldName];
        this.availableFields = this.availableFields.filter(
            f => f.apiName !== fieldName
        );
        this.disabled = false;
        this.draggedField = null;
    }


    handleReorderDrop(event) {
        event.preventDefault();

        const targetField = event.currentTarget.dataset.name;
        if (!targetField || !this.draggedField) return;

        if (['Name', 'Company'].includes(this.draggedField)) return;
        if (['Name', 'Company'].includes(targetField)) return;

        const fromIndex = this.selectedFields.indexOf(this.draggedField);
        const toIndex = this.selectedFields.indexOf(targetField);

        if (fromIndex === -1 || toIndex === -1) return;

        this.selectedFields = this.moveItemInArray(
            [...this.selectedFields],
            fromIndex,
            toIndex
        );

        this.draggedField = null;
    }

    moveItemInArray(arr, from, to) {
        const item = arr.splice(from, 1)[0];
        arr.splice(to, 0, item);
        return arr;
    }

    removeField(event) {
        const field = event.currentTarget.dataset.name;
        if(field != null){
            this.disabled = false;
        }
        
        if (!field || ['Name', 'Company'].includes(field)) return;

        this.selectedFields = this.selectedFields.filter(f => f !== field);
       

        this.availableFields = [
            ...this.availableFields,
            { apiName: field, label: this.allFieldsMap[field]?.label || field }
        ];
        
    }

    // ---------------- SAVE -------------------
    previousLength = 0;
    handleSave() {
           
        const currentLength = this.selectedFields.length;

		//FINAL SAFETY CHECK
        if (this.currentLength > this.MAX_FIELDS) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Validation Error',
                    message: 'You can save only up to 10 fields.',
                    variant: 'error'
                })
            );
            return;
        }
        
        const payload = this.displaySelectedFields.map(f => ({
            apiName: f.apiName,
            label: f.label
        }));
        
        saveSelectedFields({ selectedFields: JSON.stringify(payload) })
            .then(() => {
                 this.disabled = true;
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Success',
                        message: 'Selected Fields saved successfully',
                        variant: 'success'
                    })
                );          
                
				this.previousLength = currentLength;    
                
               
            })
            .catch(error => {
                console.error(error);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error',
                        message: 'Failed to save selected fields',
                        variant: 'error'
                    })
                );
            });
    }
}