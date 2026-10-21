import { LightningElement, api, track } from 'lwc';

export default class LeadSearchBar extends LightningElement {
    @api placeholder = 'Search for leads';
    @api value = '';
    @api suggestions = [];
    @api recentSearches = [];

    @track showDropdown = false;
    @track showClearButton = false;
    @track highlightedIndex = -1;

    /* ---------- indexed lists ---------- */

    get recentItems() {
        return this.recentSearches.map((value, index) => ({
            value,
            index,
            className:
                'dropdown-item' +
                (this.highlightedIndex === index ? ' active' : '')
        }));
    }

    get suggestionItems() {
        const offset = this.recentSearches.length;

        return this.suggestions.map((value, idx) => ({
            value,
            index: offset + idx,
            className:
                'dropdown-item' +
                (this.highlightedIndex === offset + idx ? ' active' : '')
        }));
    }

    get totalItemsCount() {
        return this.recentSearches.length + this.suggestions.length;
    }

    get allItems() {
        return [...this.recentSearches, ...this.suggestions];
    }

    /* ---------- handlers ---------- */

    handleInput(event) {
        this.value = event.target.value;
        this.showClearButton = this.value.length > 0;
        this.highlightedIndex = -1;

        this.dispatchEvent(
            new CustomEvent('searchinput', { detail: this.value })
        );
    }

    handleFocus() {
        this.showDropdown = true;
    }

    handleBlur() {
        setTimeout(() => {
            this.showDropdown = false;
            this.highlightedIndex = -1;
        }, 200);
    }

    handleClear() {
        this.value = '';
        this.showClearButton = false;
        this.highlightedIndex = -1;
        this.dispatchEvent(new CustomEvent('clear'));
    }

    handleSave() {
        this.dispatchEvent(
            new CustomEvent('save', { detail: this.value })
        );
    }

    handleSelect(event) {
        this.selectValue(event.currentTarget.dataset.value);
    }

    /* ---------- keyboard ---------- */

    handleKeyDown(event) {
        if (!this.showDropdown || this.totalItemsCount === 0) return;

        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                this.highlightedIndex =
                    (this.highlightedIndex + 1) % this.totalItemsCount;
                this.scrollIntoView();
                break;

            case 'ArrowUp':
                event.preventDefault();
                this.highlightedIndex =
                    (this.highlightedIndex - 1 + this.totalItemsCount) %
                    this.totalItemsCount;
                this.scrollIntoView();
                break;

            case 'Enter':
                if (this.highlightedIndex >= 0) {
                    event.preventDefault();
                    this.selectValue(
                        this.allItems[this.highlightedIndex]
                    );
                }
                break;
            default:
                break;
        }
    }

    selectValue(value) {
        this.value = value;
        this.showDropdown = false;
        this.highlightedIndex = -1;

        this.dispatchEvent(
            new CustomEvent('select', { detail: value })
        );
    }

    scrollIntoView() {
        requestAnimationFrame(() => {
            const el = this.template.querySelector(
                `[data-index="${this.highlightedIndex}"]`
            );
            el?.scrollIntoView({ block: 'nearest' });
        });
    }
}