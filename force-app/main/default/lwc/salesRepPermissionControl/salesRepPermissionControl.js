import { LightningElement, wire, track } from 'lwc';
// import getTeamMembers from '@salesforce/apex/UserButtonAccessController.getTeamMembers';
import getTeamMembersWithFilters from '@salesforce/apex/UserButtonAccessController.getTeamMembersWithFilters';
import getAccess from '@salesforce/apex/UserButtonAccessController.getAccess';
import updateAccess from '@salesforce/apex/UserButtonAccessController.updateAccess';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class SalesRepPermissionControl extends LightningElement {

    /* ───────── USERS ───────── */
    @track allUsers = [];
    @track filteredUsers = [];

    searchTerm = '';
    roleFilter = null;
    deptFilter = null;

    @track roleOptions = [];
    @track deptOptions = [];

    /* ───────── PERMISSIONS ───────── */
    permCreate = false;
    permEdit = false;
    permDelete = false;
    permExportCsv = false;
    permConvertLead = false;

    /* ───────── SNAPSHOTS ───────── */
    originalPermCreate = false;
    originalPermEdit = false;
    originalPermDelete = false;
    originalPermExportCsv = false;
    originalPermConvertLead = false;

    /* ───────── LOAD USERS ───────── */
    // @wire(getTeamMembers)
    // wiredUsers({ data, error }) {
    //     if (data) {
    //         this.allUsers = data.map(u => {
    //             const parts = (u.Name || '').trim().split(/\s+/);
    //             const initials = parts.map(p => p[0]).join('').slice(0, 2).toUpperCase() || '??';

    //             return {
    //                 id: u.Id,
    //                 name: u.Name || 'Unknown',
    //                 role: u.UserRole?.Name || 'No Role',
    //                 department: u.Department || 'No Department',
    //                 initials,
    //                 selected: false
    //             };
    //         });

    //         this.buildFilterOptions();
    //         this.applyFilters();
    //     } else if (error) {
    //         this.showToast('Error', 'Failed to load team members', 'error');
    //     }
    // }
    @wire(getTeamMembersWithFilters)
wiredUsers({ data, error }) {
    if (data) {

        // USERS
        this.allUsers = data.users.map(u => {
            const parts = (u.Name || '').trim().split(/\s+/);
            const initials = parts.map(p => p[0]).join('').slice(0, 2).toUpperCase();

            return {
                id: u.Id,
                name: u.Name,
                role: u.UserRole?.Name || 'No Role',
                department: u.Department || 'No Department',
                initials,
                selected: false
            };
        });

        // ROLE FILTER (FROM BACKEND)
        // this.roleOptions = [
        //     { label: '-- All Roles --', value: null },
        //     ...data.roles.sort().map(r => ({
        //         label: r,
        //         value: r
        //     }))
        // ];

        // // DEPARTMENT FILTER (FROM BACKEND)
        // this.deptOptions = [
        //     { label: '-- All Departments --', value: null },
        //     ...data.departments.sort().map(d => ({
        //         label: d,
        //         value: d
        //     }))
        // ];
        const roles = [...data.roles].sort();
        const departments = [...data.departments].sort();

        this.roleOptions = [
            { label: '-- All Roles --', value: null },
            ...roles.map(r => ({ label: r, value: r }))
        ];

        this.deptOptions = [
            { label: '-- All Departments --', value: null },
            ...departments.map(d => ({ label: d, value: d }))
        ];

        this.applyFilters();
    }
    else if (error) {
        this.showToast('Error', 'Failed to load team members', 'error');
    }
}


    /* ───────── FILTERS ───────── */
    // buildFilterOptions() {
    //     const roles = new Set();
    //     const depts = new Set();

    //     this.allUsers.forEach(u => {
    //         if (u.role !== 'No Role') roles.add(u.role);
    //         if (u.department !== 'No Department') depts.add(u.department);
    //     });

    //     this.roleOptions = [
    //         { label: '-- All Roles --', value: null },
    //         ...[...roles].sort().map(r => ({ label: r, value: r }))
    //     ];

    //     this.deptOptions = [
    //         { label: '-- All Departments --', value: null },
    //         ...[...depts].sort().map(d => ({ label: d, value: d }))
    //     ];
    // }

    handleSearch(e) {
        this.searchTerm = e.target.value.toLowerCase();
        this.applyFilters();
    }

    handleRoleFilter(e) {
        this.roleFilter = e.detail.value;
        this.applyFilters();
    }

    handleDeptFilter(e) {
        this.deptFilter = e.detail.value;
        this.applyFilters();
    }

    clearFilters() {
        this.searchTerm = '';
        this.roleFilter = null;
        this.deptFilter = null;
        this.applyFilters();
    }

    applyFilters() {
        this.filteredUsers = this.allUsers.filter(u => {
            const s = !this.searchTerm || u.name.toLowerCase().includes(this.searchTerm);
            const r = !this.roleFilter || u.role === this.roleFilter;
            const d = !this.deptFilter || u.department === this.deptFilter;
            return s && r && d;
        });
    }

    /* ───────── SELECTION ───────── */
    handleUserSelect(e) {
        const userId = e.target.dataset.userId;
        const checked = e.target.checked;

        this.allUsers = this.allUsers.map(u =>
            u.id === userId ? { ...u, selected: checked } : u
        );

        this.applyFilters();
        this.syncPermissionsFromSelection();
    }

    selectAll() {
        this.allUsers = this.allUsers.map(u =>
            this.filteredUsers.find(f => f.id === u.id)
                ? { ...u, selected: true }
                : u
        );
        this.applyFilters();
        this.syncPermissionsFromSelection();
    }

    deselectAll() {
        this.allUsers = this.allUsers.map(u => ({ ...u, selected: false }));
        this.applyFilters();
        this.syncPermissionsFromSelection();
    }

    get selectedUsers() {
        return this.allUsers.filter(u => u.selected);
    }

    /* ───────── CORE LOGIC (OLD BEHAVIOR) ───────── */
    syncPermissionsFromSelection() {
        const selected = this.selectedUsers;

        // No selection → full reset
        if (!selected.length) {
            this.resetPermissionState();
            return;
        }

        // Multiple users → bulk mode (clear + snapshot)
        if (selected.length > 1) {
            this.revokeAll();
            this.snapshotPermissions();
            return;
        }

        // Single user → load permissions (OLD behavior)
        const userId = selected[0].id;

        getAccess({ userId })
            .then(res => {
                this.permCreate = res.create;
                this.permEdit = res.edit;
                this.permDelete = res.delete;
                this.permExportCsv = res.exportCsv;
                this.permConvertLead = res.convertLead;

                this.snapshotPermissions();
            })
            .catch(() => {
                this.showToast('Error', 'Failed to load permissions', 'error');
            });
    }

    snapshotPermissions() {
        this.originalPermCreate = this.permCreate;
        this.originalPermEdit = this.permEdit;
        this.originalPermDelete = this.permDelete;
        this.originalPermExportCsv = this.permExportCsv;
        this.originalPermConvertLead = this.permConvertLead;
    }

    resetPermissionState() {
        this.permCreate = false;
        this.permEdit = false;
        this.permDelete = false;
        this.permExportCsv = false;
        this.permConvertLead = false;
        this.snapshotPermissions();
    }

    /* ───────── CHECKBOX HANDLERS ───────── */
    handlePermCreate(e) { this.permCreate = e.target.checked; }
    handlePermEdit(e) { this.permEdit = e.target.checked; }
    handlePermDelete(e) { this.permDelete = e.target.checked; }
    handlePermExportCsv(e) { this.permExportCsv = e.target.checked; }
    handlePermConvertLead(e) { this.permConvertLead = e.target.checked; }

    grantAll() {
        this.permCreate = this.permEdit = this.permDelete =
        this.permExportCsv = this.permConvertLead = true;
    }

    revokeAll() {
        this.permCreate = this.permEdit = this.permDelete =
        this.permExportCsv = this.permConvertLead = false;
    }

    /* ───────── SAVE ───────── */
    saveBulkPermissions() {
        const ids = this.selectedUsers.map(u => u.id);
        if (!ids.length || this.disableSave) return;

        updateAccess({
            userIds: ids,
            canCreate: this.permCreate,
            canEdit: this.permEdit,
            canDelete: this.permDelete,
            canExportCsv: this.permExportCsv,
            canConvertLead: this.permConvertLead
        })
        .then(() => {
            this.snapshotPermissions();
            this.showToast(
                'Success',
                `Permissions updated for ${ids.length} member(s)`,
                'success'
            );
        })
        .catch(() => {
            this.showToast('Error', 'Failed to update permissions', 'error');
        });
    }

    /* ───────── RESET (OLD cancel) ───────── */
    resetAll() {
        this.allUsers = this.allUsers.map(u => ({ ...u, selected: false }));
        this.resetPermissionState();
        this.clearFilters();
    }

    /* ───────── COMPUTED ───────── */
    get hasUsers() {
        return this.filteredUsers.length > 0;
    }

    get selectedCount() {
        return this.selectedUsers.length;
    }

    get totalCount() {
        return this.filteredUsers.length;
    }

    get hasSelection() {
        return this.selectedCount > 0;
    }

    get hasChanges() {
        return this.hasSelection && (
            this.permCreate !== this.originalPermCreate ||
            this.permEdit !== this.originalPermEdit ||
            this.permDelete !== this.originalPermDelete ||
            this.permExportCsv !== this.originalPermExportCsv ||
            this.permConvertLead !== this.originalPermConvertLead
        );
    }

    get disableSave() {
        return !this.hasChanges;
    }

    get saveButtonClass() {
        return 'btn btn-primary' + (this.disableSave ? ' disabled' : '');
    }

    /* ───────── UTIL ───────── */
    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}