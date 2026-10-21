import { LightningElement, track } from 'lwc';

export default class ZeroClickSidebar extends LightningElement {
    @track activeMenu = 'Leads';
    @track menuItems = [];

    // 🔥 OPEN BY DEFAULT
    isSidebarOpen = false;

    toggleSidebar = () => {
        this.isSidebarOpen = !this.isSidebarOpen;
    };

    get computedSidebarClass() {
        return this.isSidebarOpen
            ? 'sidebar sidebar-open'
            : 'sidebar sidebar-collapsed';
    }

    connectedCallback() {
        this.menuItems = [
            { id: 'leads', name: 'Leads',title:'dashboard', label: 'Leads', icon: 'standard:lead', className: 'menu-item active' },
            { id: 'csv', name: 'CSV Upload',title: 'CSV Upload' ,label: 'CSV Upload', icon: 'standard:logging', className: 'menu-item' },
            { id: 'notes', name: 'Sticky Notes',title:'Sticky Notes', label: 'Sticky Notes', icon: 'standard:note', className: 'menu-item' },
            { id: 'kanban', name: 'Kanban View',title:'Kanban View' ,label: 'Kanban View', icon: 'standard:kanban', className: 'menu-item' },
            { id: 'integrations', name: 'Integrations',title:'Integrations' ,label: 'Integrations', icon: 'standard:connected_apps', className: 'menu-item' },
            { id: 'profile', name: 'Profile',title:'Profile', label: 'Profile', icon: 'standard:individual', className: 'menu-item' },
            { id: 'settings', name: 'Settings',title:'Settings' ,label: 'Settings', icon: 'standard:settings', className: 'menu-item' }
        ];
    }

    handleMenuClick(event) {
        const selectedName = event.currentTarget.dataset.name;
        this.activeMenu = selectedName;

        this.menuItems = this.menuItems.map(item => ({
            ...item,
            className: item.name === selectedName ? 'menu-item active' : 'menu-item'
        }));

        this.dispatchEvent(
            new CustomEvent('menuchange', {
                detail: { selected: selectedName }
            })
        );
    }
}