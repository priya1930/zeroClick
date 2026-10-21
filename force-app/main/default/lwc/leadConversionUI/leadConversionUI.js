// import { LightningElement, track } from 'lwc';

// export default class LeadConversionUI extends LightningElement {
//   @track selectedOption = 'new';
//   @track isExpanded = false;

//   get isNewAccount() {
//     return this.selectedOption === 'new';
//   }
//   get isExistingAccount() {
//     return this.selectedOption === 'existing';
//   }
//   get disableNewAccount() {
//     return !this.isNewAccount;
//   }
//   get disableExistingAccount() {
//     return !this.isExistingAccount;
//   }

//   get chevronIcon() {
//     return this.isExpanded ? 'utility:chevrondown' : 'utility:chevronright';
//   }

//   handleOptionChange(event) {
//     this.selectedOption = event.target.value;
//   }

//   toggleSection() {
//     this.isExpanded = !this.isExpanded;
//   }

//   handleClose() {
//     this.dispatchEvent(new CustomEvent('close'));
//   }
// }
// ``


// import { LightningElement, api, wire, track } from 'lwc';
// import getLeadDetails from '@salesforce/apex/LeadConversionController.getLeadDetails';
// import searchAccounts from '@salesforce/apex/LeadConversionController.searchAccounts';
// import convertLeadWithAccount from '@salesforce/apex/LeadConversionController.convertLeadWithAccount';

// export default class LeadConversion extends LightningElement {
//     @api recordId; 
//     @track lead;
//     @track accountOptions = [
//         { label: 'Create New Account', value: 'new' },
//         { label: 'Choose Existing Account', value: 'existing' }
//     ];
//     selectedAccountOption = 'new';
//     isExistingAccount = false;
//     isNewAccount = true;
//     accountSearchResults = [];
//     accountId;
//     newAccountName = '';
//     createOpportunity = true;
//     opportunityName = '';
//     closeDate;
//     stageName = 'Prospecting';

//     @wire(getLeadDetails, { leadId: '$recordId' })
//     wiredLead({ error, data }) {
//         if (data) {
//             this.lead = data;
//             this.opportunityName = `${data.Company} Opportunity`;
//         } else if (error) {
//             console.error(error);
//         }
//     }

//     handleAccountOptionChange(event) {
//         this.selectedAccountOption = event.detail.value;
//         this.isExistingAccount = this.selectedAccountOption === 'existing';
//         this.isNewAccount = this.selectedAccountOption === 'new';
//     }

//     handleAccountSearch(event) {
//         const searchKey = event.target.value;
//         if (searchKey.length > 2) {
//             searchAccounts({ searchKey })
//                 .then(result => {
//                     this.accountSearchResults = result.map(acc => ({ label: acc.Name, value: acc.Id }));
//                 })
//                 .catch(error => console.error(error));
//         }
//     }

//     handleAccountSelect(event) {
//         this.accountId = event.detail.value;
//     }

//     handleNewAccountName(event) {
//         this.newAccountName = event.target.value;
//     }

//     handleOpportunityToggle(event) {
//         this.createOpportunity = event.target.checked;
//     }

//     handleOpportunityName(event) {
//         this.opportunityName = event.target.value;
//     }

//     handleCloseDate(event) {
//         this.closeDate = event.target.value;
//     }

//     handleStageChange(event) {
//         this.stageName = event.detail.value;
//     }

//     handleConvert() {
//         convertLeadWithAccount({
//             leadId: this.recordId,
//             createOpportunity: this.createOpportunity,
//             opportunityName: this.opportunityName,
//             closeDate: this.closeDate,
//             stageName: this.stageName,
//             accountId: this.accountId,
//             newAccountName: this.newAccountName
//         })
//             .then(result => {
//                 alert('Lead converted successfully! Account Id: ' + result);
//             })
//             .catch(error => {
//                 console.error(error);
//             });
//     }
// }






// import { LightningElement, wire } from 'lwc';
// import { getObjectInfo, getPicklistValuesByRecordType } from 'lightning/uiObjectInfoApi';
// import LEAD_OBJECT from '@salesforce/schema/Lead';

// export default class WorldLocationExplorer extends LightningElement {

//     allCountries = [];
//     filteredCountries = [];
//     states = [];

//     selectedRegion = 'ALL';
//     selectedCountry = null;
//     selectedStates = []; // <-- array for multiple selected states
//     searchKey = '';

//     controllerValues;
//     dependentValues;

//     regionOptions = [
//         { label: 'All', value: 'ALL', class: 'region-card' },
//         { label: 'North America', value: 'North America', class: 'region-card' },
//         { label: 'South America', value: 'South America', class: 'region-card' },
//         { label: 'Europe', value: 'Europe', class: 'region-card' },
//         { label: 'Asia', value: 'Asia', class: 'region-card' },
//         { label: 'Oceania', value: 'Oceania', class: 'region-card' },
//         { label: 'Africa & Middle East', value: 'Africa & Middle East', class: 'region-card' }
//     ];

//     // -------------------------
//     // REGION → COUNTRY MAP
//     // -------------------------
//   countryRegionMap = {
//     // 🌎 North America
//     'United States': 'North America',
//     'Canada': 'North America',
//     'Mexico': 'North America',
//     'Greenland': 'North America',
//     'Saint Pierre and Miquelon': 'North America',
//     'Bermuda': 'North America',
//     'Bahamas': 'North America',
//     'Barbados': 'North America',
//     'Belize': 'North America',
//     'Costa Rica': 'North America',
//     'Cuba': 'North America',
//     'Dominican Republic': 'North America',
//     'El Salvador': 'North America',
//     'Guatemala': 'North America',
//     'Haiti': 'North America',
//     'Honduras': 'North America',
//     'Jamaica': 'North America',
//     'Nicaragua': 'North America',
//     'Panama': 'North America',
//     'Trinidad and Tobago': 'North America',
//     'Saint Kitts and Nevis': 'North America',
//     'Saint Lucia': 'North America',
//     'Saint Vincent and the Grenadines': 'North America',
//     'Grenada': 'North America',
//     'Antigua and Barbuda': 'North America',
//     'Dominica': 'North America',
//     'Aruba': 'North America',
//     'Curaçao': 'North America',
//     'Saint Martin': 'North America',
//     'Anguilla': 'North America',
//     'Montserrat': 'North America',
//     'Turks and Caicos Islands': 'North America',
//     'Virgin Islands, British': 'North America',
//     'Virgin Islands, U.S.': 'North America',

//     // 🌎 South America
//     'Argentina': 'South America',
//     'Bolivia': 'South America',
//     'Brazil': 'South America',
//     'Chile': 'South America',
//     'Colombia': 'South America',
//     'Ecuador': 'South America',
//     'Guyana': 'South America',
//     'Paraguay': 'South America',
//     'Peru': 'South America',
//     'Suriname': 'South America',
//     'Uruguay': 'South America',
//     'Venezuela': 'South America',
//     'French Guiana': 'South America',
//     'Falkland Islands': 'South America',

//     // 🌍 Europe
//     'Albania': 'Europe',
//     'Andorra': 'Europe',
//     'Austria': 'Europe',
//     'Belarus': 'Europe',
//     'Belgium': 'Europe',
//     'Bosnia and Herzegovina': 'Europe',
//     'Bulgaria': 'Europe',
//     'Croatia': 'Europe',
//     'Cyprus': 'Europe',
//     'Czech Republic': 'Europe',
//     'Denmark': 'Europe',
//     'Estonia': 'Europe',
//     'Finland': 'Europe',
//     'France': 'Europe',
//     'Germany': 'Europe',
//     'Greece': 'Europe',
//     'Hungary': 'Europe',
//     'Iceland': 'Europe',
//     'Ireland': 'Europe',
//     'Italy': 'Europe',
//     'Latvia': 'Europe',
//     'Lithuania': 'Europe',
//     'Luxembourg': 'Europe',
//     'Malta': 'Europe',
//     'Moldova': 'Europe',
//     'Monaco': 'Europe',
//     'Montenegro': 'Europe',
//     'Netherlands': 'Europe',
//     'North Macedonia': 'Europe',
//     'Norway': 'Europe',
//     'Poland': 'Europe',
//     'Portugal': 'Europe',
//     'Romania': 'Europe',
//     'San Marino': 'Europe',
//     'Serbia': 'Europe',
//     'Slovakia': 'Europe',
//     'Slovenia': 'Europe',
//     'Spain': 'Europe',
//     'Sweden': 'Europe',
//     'Switzerland': 'Europe',
//     'Ukraine': 'Europe',
//     'United Kingdom': 'Europe',
//     'Vatican City': 'Europe',

//     // 🌏 Asia
//     'Afghanistan': 'Asia',
//     'Armenia': 'Asia',
//     'Azerbaijan': 'Asia',
//     'Bahrain': 'Asia',
//     'Bangladesh': 'Asia',
//     'Bhutan': 'Asia',
//     'Brunei': 'Asia',
//     'Cambodia': 'Asia',
//     'China': 'Asia',
//     'Georgia': 'Asia',
//     'India': 'Asia',
//     'Indonesia': 'Asia',
//     'Iran': 'Asia',
//     'Iraq': 'Asia',
//     'Israel': 'Asia',
//     'Japan': 'Asia',
//     'Jordan': 'Asia',
//     'Kazakhstan': 'Asia',
//     'Kuwait': 'Asia',
//     'Kyrgyzstan': 'Asia',
//     'Laos': 'Asia',
//     'Lebanon': 'Asia',
//     'Malaysia': 'Asia',
//     'Maldives': 'Asia',
//     'Mongolia': 'Asia',
//     'Myanmar': 'Asia',
//     'Nepal': 'Asia',
//     'North Korea': 'Asia',
//     'Oman': 'Asia',
//     'Pakistan': 'Asia',
//     'Palestine': 'Asia',
//     'Philippines': 'Asia',
//     'Qatar': 'Asia',
//     'Saudi Arabia': 'Asia',
//     'Singapore': 'Asia',
//     'South Korea': 'Asia',
//     'Sri Lanka': 'Asia',
//     'Syria': 'Asia',
//     'Tajikistan': 'Asia',
//     'Thailand': 'Asia',
//     'Timor-Leste': 'Asia',
//     'Turkey': 'Asia',
//     'Turkmenistan': 'Asia',
//     'United Arab Emirates': 'Asia',
//     'Uzbekistan': 'Asia',
//     'Vietnam': 'Asia',
//     'Yemen': 'Asia',

//     // 🌊 Oceania
//     'Australia': 'Oceania',
//     'New Zealand': 'Oceania',
//     'Fiji': 'Oceania',
//     'Papua New Guinea': 'Oceania',
//     'Samoa': 'Oceania',
//     'Tonga': 'Oceania',
//     'Vanuatu': 'Oceania',
//     'Solomon Islands': 'Oceania',
//     'Kiribati': 'Oceania',
//     'Micronesia': 'Oceania',
//     'Palau': 'Oceania',
//     'Marshall Islands': 'Oceania',
//     'Tuvalu': 'Oceania',
//     'Nauru': 'Oceania',

//     // 🌍 Africa
//     'Algeria': 'Africa',
//     'Angola': 'Africa',
//     'Benin': 'Africa',
//     'Botswana': 'Africa',
//     'Burkina Faso': 'Africa',
//     'Burundi': 'Africa',
//     'Cabo Verde': 'Africa',
//     'Cameroon': 'Africa',
//     'Central African Republic': 'Africa',
//     'Chad': 'Africa',
//     'Comoros': 'Africa',
//     'Congo': 'Africa',
//     'Democratic Republic of the Congo': 'Africa',
//     'Djibouti': 'Africa',
//     'Equatorial Guinea': 'Africa',
//     'Eritrea': 'Africa',
//     'Eswatini': 'Africa',
//     'Ethiopia': 'Africa',
//     'Gabon': 'Africa',
//     'Gambia': 'Africa',
//     'Ghana': 'Africa',
//     'Guinea': 'Africa',
//     'Guinea-Bissau': 'Africa',
//     'Ivory Coast': 'Africa',
//     'Kenya': 'Africa',
//     'Lesotho': 'Africa',
//     'Liberia': 'Africa',
//     'Libya': 'Africa',
//     'Madagascar': 'Africa',
//     'Malawi': 'Africa',
//     'Mali': 'Africa',
//     'Mauritania': 'Africa',
//     'Mauritius': 'Africa',
//     'Morocco': 'Africa',
//     'Mozambique': 'Africa',
//     'Namibia': 'Africa',
//     'Niger': 'Africa',
//     'Nigeria': 'Africa',
//     'Rwanda': 'Africa',
//     'São Tomé and Príncipe': 'Africa',
//     'Senegal': 'Africa',
//     'Seychelles': 'Africa',
//     'Sierra Leone': 'Africa',
//     'Somalia': 'Africa',
//     'South Africa': 'Africa',
//     'South Sudan': 'Africa',
//     'Sudan': 'Africa',
//     'Tanzania': 'Africa',
//     'Togo': 'Africa',
//     'Tunisia': 'Africa',
//     'Uganda': 'Africa',
//     'Zambia': 'Africa',
//     'Zimbabwe': 'Africa'
// };

//     @wire(getObjectInfo, { objectApiName: LEAD_OBJECT })
//     objectInfo;

//     @wire(getPicklistValuesByRecordType, {
//         objectApiName: LEAD_OBJECT,
//         recordTypeId: '$objectInfo.data.defaultRecordTypeId'
//     })
//     picklistHandler({ data }) {
//         if (data) {
//             this.allCountries = data.picklistFieldValues.CountryCode.values.map(c => ({
//                 label: c.label,
//                 value: c.value,
//                 class: 'card'
//             }));
//             this.filteredCountries = [...this.allCountries];

//             this.controllerValues = data.picklistFieldValues.StateCode.controllerValues;
//             this.dependentValues = data.picklistFieldValues.StateCode.values;
//         }
//     }

//     // -------------------------
//     // FILTER COUNTRIES
//     // -------------------------
//     applyFilters() {
//         this.filteredCountries = this.allCountries
//             .filter(country => {
//                 const matchesSearch = !this.searchKey || country.label.toLowerCase().includes(this.searchKey);
//                 let matchesRegion = true;
//                 if (this.selectedRegion !== 'ALL') {
//                     matchesRegion = this.countryRegionMap[country.label] === this.selectedRegion;
//                 }
//                 return matchesSearch && matchesRegion;
//             })
//             .map(country => ({
//                 ...country,
//                 class: `card ${this.selectedCountry === country.value ? 'selected' : ''}`
//             }));

//         // Highlight selected region
//         this.regionOptions = this.regionOptions.map(region => ({
//             ...region,
//             class: `region-card ${this.selectedRegion === region.value ? 'selected' : ''}`
//         }));

//         this.selectedCountry = null;
//         this.selectedStates = [];
//         this.states = [];
//     }

//     // -------------------------
//     // HANDLERS
//     // -------------------------
//     handleRegionClick(event) {
//         this.selectedRegion = event.currentTarget.dataset.value;
//         this.applyFilters();
//     }

//     handleSearch(event) {
//         this.searchKey = event.target.value.toLowerCase();
//         this.applyFilters();
//     }

//     handleCountrySelect(event) {
//         this.selectedCountry = event.currentTarget.dataset.value;
//         const key = this.controllerValues[this.selectedCountry];
//         this.states = key !== undefined
//             ? this.dependentValues
//                 .filter(s => s.validFor.includes(key))
//                 .map(s => ({
//                     label: s.label,
//                     value: s.value,
//                     class: 'pill'
//                 }))
//             : [];

//         this.filteredCountries = this.filteredCountries.map(c => ({
//             ...c,
//             class: `card ${this.selectedCountry === c.value ? 'selected' : ''}`
//         }));

//         this.selectedStates = []; // reset multi-select when changing country
//     }

//     handleStateSelect(event) {
//         const stateValue = event.currentTarget.dataset.value;

//         // toggle selection in the array
//         if (this.selectedStates.includes(stateValue)) {
//             this.selectedStates = this.selectedStates.filter(s => s !== stateValue);
//         } else {
//             this.selectedStates = [...this.selectedStates, stateValue];
//         }

//         // update pill classes
//         this.states = this.states.map(s => ({
//             ...s,
//             class: `pill ${this.selectedStates.includes(s.value) ? 'selected-pill' : ''}`
//         }));
//     }
// }



import { LightningElement, track,api } from 'lwc';
import getCountriesWithStates from '@salesforce/apex/LeadCountryRegionHandler.getCountriesWithStates';
import { countriesWithFlags } from 'c/constants';
export default class WorldLocationExplorer extends LightningElement {

    // -------------------------
    // DATA
    // -------------------------
    @track allCountries = [];
    @track filteredCountries = [];
    @track states = [];
    @track isSidebarOpen = true;
    selectedRegion = 'ALL';
    selectedCountry = null;
    selectedStates = [];
    searchKey = '';
    flagMap = {};
    countriesWithoutFlags = [];
    @api hamburgerMenu

    // Raw API data
    countryStateData = [];

    // -------------------------
    // REGION OPTIONS (UNCHANGED)
    // -------------------------
    regionOptions = [
        { label: 'All', value: 'ALL', class: 'region-card' },
        { label: 'North America', value: 'North America', class: 'region-card' },
        { label: 'South America', value: 'South America', class: 'region-card' },
        { label: 'Europe', value: 'Europe', class: 'region-card' },
        { label: 'Asia', value: 'Asia', class: 'region-card' },
        { label: 'Oceania', value: 'Oceania', class: 'region-card' },
        { label: 'Africa & Middle East', value: 'Africa & Middle East', class: 'region-card' }
    ];

    // -------------------------
    // COUNTRY → REGION MAP (UNCHANGED)
    // -------------------------

    countryRegionMap = {
        'United States': 'North America',
        'Canada': 'North America',
        'Mexico': 'North America',
        'Anguilla': 'North America',
        'Antigua and Barbuda': 'North America',
        'Aruba': 'North America',
        'Bahamas': 'North America',
        'Barbados': 'North America',
        'Belize': 'North America',
        'Bermuda': 'North America',
        'Bonaire, Sint Eustatius and Saba': 'North America',
        'Cayman Islands': 'North America',
        'Costa Rica': 'North America',
        'Cuba': 'North America',
        'Curaçao': 'North America',
        'Dominica': 'North America',
        'Dominican Republic': 'North America',
        'El Salvador': 'North America',
        'Grenada': 'North America',
        'Guadeloupe': 'North America',
        'Guatemala': 'North America',
        'Haiti': 'North America',
        'Honduras': 'North America',
        'Jamaica': 'North America',
        'Martinique': 'North America',
        'Montserrat': 'North America',
        'Nicaragua': 'North America',
        'Panama': 'North America',
        'Saint Barthélemy': 'North America',
        'Saint Kitts and Nevis': 'North America',
        'Saint Lucia': 'North America',
        'Saint Martin (French part)': 'North America',
        'Saint Pierre and Miquelon': 'North America',
        'Saint Vincent and the Grenadines': 'North America',
        'Trinidad and Tobago': 'North America',
        'Turks and Caicos Islands': 'North America',
        'Virgin Islands, British': 'North America',

        'Argentina': 'South America',
        'Bolivia, Plurinational State of': 'South America',
        'Brazil': 'South America',
        'Chile': 'South America',
        'Colombia': 'South America',
        'Ecuador': 'South America',
        'Falkland Islands (Malvinas)': 'South America',
        'French Guiana': 'South America',
        'Guyana': 'South America',
        'Paraguay': 'South America',
        'Peru': 'South America',
        'Suriname': 'South America',
        'Uruguay': 'South America',
        'Venezuela, Bolivarian Republic of': 'South America',

        'Aland Islands': 'Europe',
        'Albania': 'Europe',
        'Andorra': 'Europe',
        'Austria': 'Europe',
        'Belarus': 'Europe',
        'Belgium': 'Europe',
        'Bosnia and Herzegovina': 'Europe',
        'Bulgaria': 'Europe',
        'Croatia': 'Europe',
        'Cyprus': 'Europe',
        'Czech Republic': 'Europe',
        'Denmark': 'Europe',
        'Estonia': 'Europe',
        'Finland': 'Europe',
        'France': 'Europe',
        'Germany': 'Europe',
        'Greece': 'Europe',
        'Hungary': 'Europe',
        'Iceland': 'Europe',
        'Ireland': 'Europe',
        'Italy': 'Europe',
        'Netherlands': 'Europe',
        'Norway': 'Europe',
        'Poland': 'Europe',
        'Portugal': 'Europe',
        'Romania': 'Europe',
        'Spain': 'Europe',
        'Sweden': 'Europe',
        'Switzerland': 'Europe',
        'Ukraine': 'Europe',
        'United Kingdom': 'Europe',

        'India': 'Asia',
        'China': 'Asia',
        'Japan': 'Asia',
        'Singapore': 'Asia',
        'Malaysia': 'Asia',
        'Indonesia': 'Asia',
        'Thailand': 'Asia',
        'Vietnam': 'Asia',

        'Australia': 'Oceania',
        'New Zealand': 'Oceania',

        'South Africa': 'Africa & Middle East',
        'Nigeria': 'Africa & Middle East',
        'Kenya': 'Africa & Middle East',
        'Egypt': 'Africa & Middle East',
        'United Arab Emirates': 'Africa & Middle East',
        'Saudi Arabia': 'Africa & Middle East'
    };



    // -------------------------
    // FETCH API DATA
    // -------------------------
    connectedCallback() {

    countriesWithFlags.countries.forEach(c => {
            this.flagMap[c.iso2] = c.flagPng_256; // or c.flagSvg
        });

        getCountriesWithStates()
            .then(response => {
                console.log('API RESPONSE:', response);

                if (response && response.data) {
                    this.countryStateData = response.data;

                    // this.allCountries = response.data.map(c => ({
                    //     label: c.name,
                    //     value: c.name,
                    //     class: 'card'
                    // }));

                    this.allCountries = response.data.map(c => {
                            const iso2 = c.iso2 ? c.iso2.toUpperCase() : '';
                            const flagUrl = this.flagMap[iso2];
                            if (!flagUrl) {
                        this.countriesWithoutFlags.push(c.name);
                    }
                            return {
                                label: c.name,
                                value: c.name,
                                // flagUrl: countriesWithFlags[iso2] || '',
                                flagUrl: this.flagMap[iso2] || '',
                                class: 'card'
                            };
                        });


                    this.filteredCountries = [...this.allCountries];
                    console.log('Countries without flags:', this.countriesWithoutFlags);
                    console.log(' this.filteredCountries::: ',  this.filteredCountries);
                }
            })
            .catch(error => {
                console.error('API ERROR:', error);
            });
    }

    // -------------------------
    // FILTER COUNTRIES
    // -------------------------
   applyFilters() {
    // If a country is selected, skip filtering
    if (this.selectedCountry) {
        // Keep only the selected country visible
        this.filteredCountries = this.allCountries.map(c => ({
            ...c,
            class: c.value === this.selectedCountry ? 'card selected' : 'card hidden'
        }));
        return;
    }

    // No country selected → normal filtering
    this.filteredCountries = this.allCountries
        .filter(country => {
            const matchesSearch =
                !this.searchKey ||
                country.label.toLowerCase().includes(this.searchKey);

            let matchesRegion = true;
            if (this.selectedRegion !== 'ALL') {
                matchesRegion =
                    this.countryRegionMap[country.label] === this.selectedRegion;
            }

            return matchesSearch && matchesRegion;
        })
        .map(country => ({
            ...country,
            class: 'card'
        }));

    // Update region button styles
    this.regionOptions = this.regionOptions.map(region => ({
        ...region,
        class: `region-card ${this.selectedRegion === region.value ? 'selected' : ''}`
    }));
}




    // -------------------------
    // HANDLERS
    // -------------------------
    handleRegionClick(event) {
        this.selectedRegion = event.currentTarget.dataset.value;
        this.applyFilters();
         this.dispatchLocationChange();
    }

    handleSearch(event) {
        this.searchKey = event.target.value.toLowerCase();
        this.applyFilters();
    }
   handleCountrySelect(event) {
        const clickedCountry = event.currentTarget.dataset.value;

        // Toggle selection: if clicked again, reset
        if (this.selectedCountry === clickedCountry) {
            this.resetCountries();
            return;
        }

        this.selectedCountry = clickedCountry;

        const country = this.countryStateData.find(
            c => c.name === this.selectedCountry
        );

        // Load states
        this.states = country
            ? country.states.map(s => ({
                label: s.name,
                value: s.name,
                class: 'pill'
            }))
            : [];

        this.selectedStates = [];

        // Hide all other countries
        this.filteredCountries = this.allCountries.map(c => ({
            ...c,
            class: c.value === this.selectedCountry ? 'card selected' : 'card hidden'
        }));
        this.dispatchLocationChange();
    }


     resetCountries() {
        this.selectedCountry = null;
        this.states = [];
        this.selectedStates = [];

        // Show all countries again
        this.filteredCountries = this.filteredCountries.map(c => ({
            ...c,
            class: 'card'
        }));
         this.dispatchLocationChange();
    }

    handleStateSelect(event) {
        const stateValue = event.currentTarget.dataset.value;

        if (this.selectedStates.includes(stateValue)) {
            this.selectedStates = this.selectedStates.filter(s => s !== stateValue);
        } else {
            this.selectedStates = [...this.selectedStates, stateValue];
        }

        this.states = this.states.map(s => ({
            ...s,
            class: `pill ${this.selectedStates.includes(s.value) ? 'selected-pill' : ''}`
        }));

        this.dispatchLocationChange();
    }

    dispatchLocationChange() {
        const locationData = {
            region: this.selectedRegion,
            country: this.selectedCountry,
            states: this.selectedStates
        };

        this.dispatchEvent(
            new CustomEvent('locationchange', {
                detail: locationData,
                bubbles: true,
                composed: true
            })
        );
    }


     toggleSidebar() {
        this.isSidebarOpen = !this.isSidebarOpen;
    }

    get sidebarClass() {
        return this.isSidebarOpen ? 'sidebar open' : 'sidebar';
    }
}