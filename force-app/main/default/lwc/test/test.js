import { LightningElement, api } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class CustomFileUpload extends LightningElement {

    @api recordId;

    acceptedFormats = [
        '.pdf',
        '.png',
        '.jpg',
        '.jpeg',
        '.doc',
        '.docx',
        '.xls',
        '.xlsx'
    ];

    handleUploadFinished(event) {

        const uploadedFiles = event.detail.files;

        this.dispatchEvent(
            new ShowToastEvent({
                title: 'Success',
                message: `${uploadedFiles.length} file(s) uploaded successfully.`,
                variant: 'success'
            })
        );
    }
}