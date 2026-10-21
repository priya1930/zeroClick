import { LightningElement, api} from 'lwc';
export default class StickyNotesModal extends LightningElement {
  
  @api title;
  @api date;
  @api description;

  handleClose() {
    this.dispatchEvent(new CustomEvent('closemodal'));
  }
}