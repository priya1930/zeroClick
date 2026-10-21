import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex }  from '@salesforce/apex';
import getTasks from '@salesforce/apex/TaskController.getTasks';
import createTask from '@salesforce/apex/TaskController.createTask';
import updateTask   from '@salesforce/apex/TaskController.updateTask';
import deleteTask   from '@salesforce/apex/TaskController.deleteTask';
import getAssignees from '@salesforce/apex/TaskController.getAssignees';
import getLoggedInUser from '@salesforce/apex/UserController.getLoggedInUser';

const PRIORITY_THEMES = {
    High: {
        cardClass:        'note-card note-card-high',
        badgeClass:       'priority-badge badge-high',
        label:            '↑ High',
        stripeStyle:      'background: linear-gradient(135deg, #e53e3e, #c0392b);',
        pinStyle:         'color: #c0392b;',
        popupClass:       'note-popup popup-high',
        popupHeaderStyle: 'background: linear-gradient(135deg, #e53e3e, #c0392b);',
        dotStyle:         'background:#fff;',
        pillDot:          'background:#c0392b;',
    },
    Medium: {
        cardClass:        'note-card note-card-medium',
        badgeClass:       'priority-badge badge-medium',
        label:            '— Medium',
        stripeStyle:      'background: linear-gradient(135deg, #f6a623, #dd7a01);',
        pinStyle:         'color: #dd7a01;',
        popupClass:       'note-popup popup-medium',
        popupHeaderStyle: 'background: linear-gradient(135deg, #f6a623, #dd7a01);',
        dotStyle:         'background:#fff;',
        pillDot:          'background:#dd7a01;',
    },
    Low: {
        cardClass:        'note-card note-card-low',
        badgeClass:       'priority-badge badge-low',
        label:            '↓ Low',
        stripeStyle:      'background: linear-gradient(135deg, #38a169, #2e7d32);',
        pinStyle:         'color: #2e7d32;',
        popupClass:       'note-popup popup-low',
        popupHeaderStyle: 'background: linear-gradient(135deg, #38a169, #2e7d32);',
        dotStyle:         'background:#fff;',
        pillDot:          'background:#2e7d32;',
    },
    Normal: {
        cardClass:        'note-card note-card-normal',
        badgeClass:       'priority-badge badge-normal',
        label:            'Normal',
        stripeStyle:      'background: linear-gradient(135deg, #4a90d9, #0176d3);',
        pinStyle:         'color: #0176d3;',
        popupClass:       'note-popup popup-normal',
        popupHeaderStyle: 'background: linear-gradient(135deg, #4a90d9, #0176d3);',
        dotStyle:         'background:#fff;',
        pillDot:          'background:#0176d3;',
    },
};

const AVATAR_COLORS = [
    '#0176d3', '#5867e8', '#2e844a', '#dd7a01',
    '#c2185b', '#6a1b9a', '#e65100', '#1565c0',
];

// ── Single source of truth for status ────────────────────────────
const SF_STATUS_IN = {
    'Not Started':        'not_started',
    'In Progress':        'in_progress',
    'Waiting on someone': 'waiting',
    'Complete':           'complete',   // ← Deferred removed, Complete added
};
const SF_STATUS_OUT = {
    not_started: 'Not Started',
    in_progress: 'In Progress',
    waiting:     'Waiting on someone',
    complete:    'Complete',            // ← deferred removed, complete added
};

const STATUS_MAP = {
    not_started: { label: 'Not Started', cls: 'status-badge status-not-started' },
    in_progress: { label: 'In Progress', cls: 'status-badge status-in-progress' },
    waiting:     { label: 'Waiting',     cls: 'status-badge status-waiting'     },
    complete:    { label: 'Complete',    cls: 'status-badge status-complete'    },
};

// CSS class applied to <select> to colour it per current status
const STATUS_SELECT_CLS = {
    not_started: 'card-status-select select-not-started',
    in_progress: 'card-status-select select-in-progress',
    waiting:     'card-status-select select-waiting',
    complete:    'card-status-select select-complete',
};

export default class CreateTaskModal extends LightningElement {

    user;

    @wire(getLoggedInUser)
    wiredUser({ error, data }) {
        if (data) { this.user = data; }
        else if (error) { console.error('Error:', error); }
    }

    @track isOpen           = false;
    @track isClosing        = false;
    @track showSuccess      = false;
    @track isLoading        = false;
    @track showModal        = false;

    @track taskSubject      = '';
    @track taskDesc         = '';
    @track dueDate          = '';
    @track taskStatus       = 'not_started';
    @track selectedPriority = 'Medium';

    @track selectedAssignees = [];
    @track searchQuery       = '';

    @track showSubjectError  = false;
    @track showDescError     = false;
    @track showAssigneeError = false;

    @track notes             = [];
    @track isInitialLoading  = true;
          wiredTaskResult    = null;

    @track selectedNote      = null;
    @track showNotePreview   = false;

    @track sfAssignees       = [];

    @track isEditMode        = false;
    @track editNoteId        = null;

    @track showDeleteConfirm = false;
    @track noteToDeleteId    = null;
    @track isDeleting        = false;

    isManager = true;

    @wire(getAssignees)
    wiredAssignees({ error, data }) {
        if (data) {
            this.sfAssignees = data.map((user, index) => ({
                id:       user.Id,
                name:     user.Name,
                role:     user.Title
                            ? user.Title + (user.Department ? ' · ' + user.Department : '')
                            : (user.Department || (user.Profile && user.Profile.Name) || ''),
                initials: user.Name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
                color:    AVATAR_COLORS[index % AVATAR_COLORS.length],
            }));
        } else if (error) {
            this.dispatchEvent(new ShowToastEvent({ title: 'Error loading users', message: error.body ? error.body.message : 'Unknown error', variant: 'error' }));
        }
    }

    @wire(getTasks)
    wiredTasks(result) {
        this.wiredTaskResult = result;
        const { error, data } = result;
        if (data) {
            this.notes        = data.tasks.map((rec, idx) => this.mapTaskToNote(rec, idx));
            this.isManager    = data.isAdmin;
            this.isInitialLoading = false;
        } else if (error) {
            this.isInitialLoading = false;
            this.dispatchEvent(new ShowToastEvent({ title: 'Error loading tasks', message: error.body ? error.body.message : 'Unknown error', variant: 'error' }));
        }
    }

    mapTaskToNote(rec) {
        let formattedDate = '';
        if (rec.ActivityDate) {
            const p = rec.ActivityDate.split('-');
            const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
            formattedDate = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
        }
        const internalStatus = SF_STATUS_IN[rec.Status] || 'not_started';
        const assigneeName   = rec.AssignTo__r ? rec.AssignTo__r.Name : '';
        const initials       = assigneeName ? assigneeName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?';
        return {
            id:             rec.Id,
            title:          rec.subject__c     || '',
            description:    rec.description__c || '',
            date:           formattedDate,
            rawDate:        rec.ActivityDate   || '',
            status:         internalStatus,
            priority:       rec.Priority       || 'Normal',
            assignToId:     rec.OwnerId        || '',
            assignToName:   assigneeName,
            assignInitials: initials,
            assignees:      rec.OwnerId ? [rec.OwnerId] : [],
            hasDate:        !!rec.ActivityDate,
            hasAssignee:    !!assigneeName,
            avatarStyle:    'background:#0176d3',
        };
    }

    get taskCountLabel() {
        const n = this.notes.length;
        return n + ' task' + (n !== 1 ? 's' : '') + ' pinned';
    }

    get overlayClass() { return this.isClosing ? 'overlay closing' : 'overlay'; }
    get modalClass()   { return this.isClosing ? 'modal closing'   : 'modal';   }

    get modalTitle()      { return this.isEditMode ? 'Edit Task'                         : 'New Task'; }
    get modalSubtitle()   { return this.isEditMode ? 'Update task details and assignees' : 'Create and assign a task to team members'; }
    get saveButtonLabel() { return this.isEditMode ? 'Save Changes'                      : 'Create Task'; }
    get savingLabel()     { return this.isEditMode ? 'Saving…'                           : 'Creating…'; }
    get successTitle()    { return this.isEditMode ? 'Task Updated!'                     : 'Task Created!'; }
    get successMessage()  { return this.isEditMode ? 'Your changes have been saved.'     : 'Your task has been added to the board.'; }

    // Modal form dropdown
    get statusOptions() {
        return [
            { value: 'not_started', label: 'Not Started',        isSelected: this.taskStatus === 'not_started' },
            { value: 'in_progress', label: 'In Progress',        isSelected: this.taskStatus === 'in_progress' },
            { value: 'waiting',     label: 'Waiting on someone', isSelected: this.taskStatus === 'waiting'     },
            { value: 'complete',    label: 'Complete',           isSelected: this.taskStatus === 'complete'    },
        ];
    }

    // Card inline dropdown — pre-selects the note's current status
    statusOptionsForNote(currentStatus) {
        return [
            { value: 'not_started', label: 'Not Started',        isSelected: currentStatus === 'not_started' },
            { value: 'in_progress', label: 'In Progress',        isSelected: currentStatus === 'in_progress' },
            { value: 'waiting',     label: 'Waiting on someone', isSelected: currentStatus === 'waiting'     },
            { value: 'complete',    label: 'Complete',           isSelected: currentStatus === 'complete'    },
        ];
    }

    get priorityOptions() {
        return Object.entries(PRIORITY_THEMES).map(([value, theme]) => {
            const isActive = value === this.selectedPriority;
            return {
                value,
                label:     theme.label,
                dotStyle:  theme.pillDot,
                pillClass: isActive
                    ? 'priority-pill pill-' + value.toLowerCase() + ' pill-active'
                    : 'priority-pill pill-inactive',
            };
        });
    }

    get filteredAssignees() {
        const q = this.searchQuery.toLowerCase().trim();
        const list = q
            ? this.sfAssignees.filter(a => a.name.toLowerCase().includes(q) || a.role.toLowerCase().includes(q))
            : this.sfAssignees;
        return list.map(a => {
            const isSelected = this.selectedAssignees.includes(a.id);
            return { ...a, isSelected, avatarStyle: 'background:' + a.color,
                optionClass: isSelected ? 'assignee-option selected' : 'assignee-option',
                checkClass:  isSelected ? 'check-mark check-active'  : 'check-mark' };
        });
    }

    get selectedAssigneeChips() {
        return this.selectedAssignees.map(id => {
            const a = this.sfAssignees.find(x => x.id === id);
            return a ? { ...a, avatarStyle: 'background:' + a.color } : null;
        }).filter(Boolean);
    }

    get hasSelectedAssignees() { return this.selectedAssignees.length > 0; }

    get subjectCountLabel() { return this.taskSubject.length + ' / 80'; }
    get subjectCountClass() { return 'char-count' + (this.taskSubject.length > 60 ? ' warn' : ''); }
    get subjectInputClass() { return 'sf-input'    + (this.showSubjectError  ? ' error' : ''); }
    get descCountLabel()    { return this.taskDesc.length + ' / 500'; }
    get descCountClass()    { return 'char-count' + (this.taskDesc.length > 450 ? ' warn' : ''); }
    get descInputClass()    { return 'sf-textarea' + (this.showDescError ? ' error' : ''); }

    // ── enrichedNotes ─────────────────────────────────────────────────
    get enrichedNotes() {
        return this.notes.map(note => {
            const theme      = PRIORITY_THEMES[note.priority] || PRIORITY_THEMES.Normal;
            const statusInfo = STATUS_MAP[note.status]        || STATUS_MAP.not_started;
            const selectCls  = STATUS_SELECT_CLS[note.status] || STATUS_SELECT_CLS.not_started;

            const assigneeList = (note.assignees || []).map(id => {
                const a = this.sfAssignees.find(x => x.id === id);
                return a ? { ...a, avatarStyle: 'background:' + a.color } : null;
            }).filter(Boolean);

            const visibleAssignees = assigneeList.slice(0, 5);
            const extraCount       = assigneeList.length > 3 ? assigneeList.length - 3 : 0;

            return {
                ...note,
                cardClass:          theme.cardClass,
                stripeStyle:        theme.stripeStyle,
                pinStyle:           theme.pinStyle,
                priorityBadgeClass: theme.badgeClass,
                priorityLabel:      theme.label,
                visibleAssignees,
                hasExtra:           extraCount > 0,
                extraLabel:         '+' + extraCount,
                hasAssignees:       note.hasAssignee || assigneeList.length > 0,
                statusLabel:        statusInfo.label,
                statusClass:        statusInfo.cls,
                hasDate:            !!note.date,
                statusOptions:      this.statusOptionsForNote(note.status),
                selectClass:        selectCls,   // drives coloured <select> styling
            };
        });
    }

    get previewNote() {
        if (!this.selectedNote) return null;
        const n          = this.selectedNote;
        const theme      = PRIORITY_THEMES[n.priority] || PRIORITY_THEMES.Normal;
        const statusInfo = STATUS_MAP[n.status]        || STATUS_MAP.not_started;
        const assigneeList = (n.assignees || []).map(id => {
            const a = this.sfAssignees.find(x => x.id === id);
            return a ? { ...a, avatarStyle: 'background:' + a.color } : null;
        }).filter(Boolean);
        return {
            ...n,
            popupClass:         theme.popupClass,
            popupHeaderStyle:   theme.popupHeaderStyle,
            dotStyle:           theme.dotStyle,
            priorityBadgeClass: theme.badgeClass,
            priorityLabel:      theme.label,
            allAssignees:       assigneeList,
            hasAssignees:       assigneeList.length > 0 || n.hasAssignee,
            statusLabel:        statusInfo.label,
            statusClass:        statusInfo.cls,
            hasDate:            !!n.date,
        };
    }

    // ── Form handlers ─────────────────────────
    handleSubjectInput(e)  { this.taskSubject = e.target.value; if (this.taskSubject.trim()) this.showSubjectError = false; }
    handleDescInput(e)     { this.taskDesc    = e.target.value; if (this.taskDesc.trim())    this.showDescError    = false; }
    handleDueDateChange(e) { this.dueDate          = e.target.value; }
    handleStatusChange(e)  { this.taskStatus        = e.target.value; }
    handlePriorityClick(e) { this.selectedPriority  = e.currentTarget.dataset.val; }
    handleSearchInput(e)   { this.searchQuery        = e.target.value; }

    handleAssigneeClick(e) {
        const id = e.currentTarget.dataset.user;
        const idx = this.selectedAssignees.indexOf(id);
        this.selectedAssignees = idx === -1
            ? [...this.selectedAssignees, id]
            : this.selectedAssignees.filter(x => x !== id);
        this.showAssigneeError = false;
    }
    handleRemoveAssignee(e) { this.selectedAssignees = this.selectedAssignees.filter(x => x !== e.currentTarget.dataset.user); }
    handleOverlayClick(e)   { if (e.target === e.currentTarget) this.closeModal(); }
    stopPropagation(e)      { e.stopPropagation(); }

    handleNoteClick(e) {
        const found = this.enrichedNotes.find(n => n.id === e.currentTarget.dataset.noteId);
        if (found) { this.selectedNote = found; this.showNotePreview = true; }
    }
    closeNotePreview() { this.showNotePreview = false; this.selectedNote = null; }

    // ── INLINE CARD STATUS CHANGE ─────────────────────────────────────
    handleCardStatusChange(e) {
        const noteId    = e.target.dataset.noteId;
        const newStatus = e.target.value;
        const sfStatus  = SF_STATUS_OUT[newStatus];
        if (!noteId || !sfStatus) return;

        const originalNote = this.notes.find(n => n.id === noteId);
        if (!originalNote) return;

        // Optimistic update
        this.notes = this.notes.map(n => n.id !== noteId ? n : { ...n, status: newStatus });

        updateTask({
            taskId:       noteId,
            subject:      originalNote.title,
            description:  originalNote.description,
            activityDate: originalNote.rawDate || null,
            status:       sfStatus,
            priority:     originalNote.priority,
            assignTo:     originalNote.assignees && originalNote.assignees[0]
                              ? originalNote.assignees[0] : originalNote.assignToId,
        })
        .then(() => refreshApex(this.wiredTaskResult))
        .then(() => {
            this.dispatchEvent(new ShowToastEvent({ title: 'Status Updated', message: 'Task status changed to ' + sfStatus, variant: 'success' }));
        })
        .catch(error => {
            this.notes = this.notes.map(n => n.id !== noteId ? n : { ...n, status: originalNote.status });
            this.dispatchEvent(new ShowToastEvent({ title: 'Error updating status', message: error.body ? error.body.message : 'Unknown error', variant: 'error' }));
        });
    }

    // ── EDIT ──────────────────────────────────
    handleEditNote(e) {
        e.stopPropagation();
        const note = this.notes.find(n => n.id === e.currentTarget.dataset.noteId);
        if (!note) return;
        this.showNotePreview = false; this.isEditMode = true; this.editNoteId = note.id;
        this.taskSubject = note.title; this.taskDesc = note.description;
        this.dueDate = note.rawDate || ''; this.taskStatus = note.status || 'not_started';
        this.selectedPriority = note.priority || 'Medium';
        this.selectedAssignees = note.assignees ? [...note.assignees] : [];
        this.searchQuery = ''; this.showSubjectError = false; this.showDescError = false;
        this.showAssigneeError = false; this.showSuccess = false;
        this.showModal = true; this.isOpen = true; this.isClosing = false;
    }

    // ── DELETE ────────────────────────────────
    handleDeleteNote(e) { e.stopPropagation(); this.noteToDeleteId = e.currentTarget.dataset.noteId; this.showDeleteConfirm = true; }
    cancelDelete()       { this.showDeleteConfirm = false; this.noteToDeleteId = null; }

    confirmDelete() {
        if (!this.noteToDeleteId) return;
        this.isDeleting = true;
        deleteTask({ taskId: this.noteToDeleteId })
        .then(() => {
            this.notes = this.notes.filter(n => n.id !== this.noteToDeleteId);
            this.showNotePreview = false; this.selectedNote = null;
            this.showDeleteConfirm = false; this.noteToDeleteId = null; this.isDeleting = false;
            this.dispatchEvent(new ShowToastEvent({ title: 'Task Deleted', message: 'The note has been removed.', variant: 'success' }));
            return refreshApex(this.wiredTaskResult);
        })
        .catch(error => {
            this.isDeleting = false;
            this.dispatchEvent(new ShowToastEvent({ title: 'Error deleting task', message: error.body ? error.body.message : 'Unknown error', variant: 'error' }));
        });
    }

    validate() {
        let ok = true;
        if (!this.taskSubject.trim())            { this.showSubjectError  = true; ok = false; }
        if (!this.taskDesc.trim())               { this.showDescError     = true; ok = false; }
        if (this.selectedAssignees.length === 0) { this.showAssigneeError = true; ok = false; }
        return ok;
    }

    handleSave() { this.isEditMode ? this.handleUpdate() : this.handleCreate(); }

    handleUpdate() {
        if (!this.validate()) return;
        this.isLoading = true;
        const subject = this.taskSubject, description = this.taskDesc,
              activityDate = this.dueDate || null, status = SF_STATUS_OUT[this.taskStatus],
              priority = this.selectedPriority, assignTo = this.selectedAssignees[0], taskId = this.editNoteId;
        updateTask({ taskId, subject, description, activityDate, status, priority, assignTo })
        .then(() => {
            const a = this.sfAssignees.find(x => x.id === assignTo);
            let formattedDate = '';
            if (activityDate) {
                const p = activityDate.split('-');
                formattedDate = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
            }
            this.notes = this.notes.map(n => n.id !== taskId ? n : {
                ...n, title: subject, description, date: formattedDate, rawDate: activityDate || '',
                status: this.taskStatus, priority, assignToId: assignTo,
                assignToName: a ? a.name : '', assignInitials: a ? a.initials : '?',
                assignees: [assignTo], hasDate: !!activityDate, hasAssignee: !!assignTo,
                avatarStyle: 'background:' + (a ? a.color : '#0176d3'),
            });
            return refreshApex(this.wiredTaskResult);
        })
        .then(() => { this.isLoading = false; this.showSuccess = true; setTimeout(() => this.closeModal(), 1500); })
        .catch(error => { this.isLoading = false; this.dispatchEvent(new ShowToastEvent({ title: 'Error updating task', message: error.body ? error.body.message : 'Unknown error', variant: 'error' })); });
    }

    handleCreate() {
        if (!this.validate()) return;
        this.isLoading = true;
        const subject = this.taskSubject, description = this.taskDesc,
              activityDate = this.dueDate || null, status = SF_STATUS_OUT[this.taskStatus],
              priority = this.selectedPriority, assignTo = this.selectedAssignees[0];
        const a = this.sfAssignees.find(x => x.id === assignTo);
        createTask({ subject, description, activityDate, status, priority, assignTo })
        .then(newId => {
            let formattedDate = '';
            if (activityDate) {
                const p = activityDate.split('-');
                formattedDate = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
            }
            this.notes = [...this.notes, {
                id: newId, title: subject, description, date: formattedDate, rawDate: activityDate || '',
                status: this.taskStatus, priority, assignToId: assignTo,
                assignToName: a ? a.name : '', assignInitials: a ? a.initials : '?',
                assignees: [assignTo], hasDate: !!activityDate,
                hasAssignee: !!assignTo, avatarStyle: 'background:' + (a ? a.color : '#0176d3'),
            }];
            return refreshApex(this.wiredTaskResult);
        })
        .then(() => { this.isLoading = false; this.showSuccess = true; setTimeout(() => this.closeModal(), 1500); })
        .catch(error => { this.isLoading = false; this.dispatchEvent(new ShowToastEvent({ title: 'Error creating task', message: error.body ? error.body.message : 'Unknown error', variant: 'error' })); });
        this.resetForm();
    }

    handleDemoModal() {
        this.isEditMode = false; this.editNoteId = null; this.resetForm();
        this.showModal = true; this.isOpen = true; this.showSuccess = false; this.isClosing = false;
    }

    closeModal() {
        this.isClosing = true;
        setTimeout(() => {
            this.isOpen = false; this.isClosing = false; this.showModal = false;
            this.showSuccess = false; this.isEditMode = false; this.editNoteId = null;
            this.dispatchEvent(new CustomEvent('close', { bubbles: true }));
        }, 200);
    }

    resetForm() {
        this.taskSubject = ''; this.taskDesc = ''; this.dueDate = '';
        this.taskStatus = 'not_started'; this.selectedPriority = 'Medium';
        this.selectedAssignees = []; this.searchQuery = '';
        this.showSubjectError = false; this.showDescError = false; this.showAssigneeError = false;
    }

    connectedCallback() {
        this._keyHandler = e => {
            if (e.key === 'Escape') {
                if (this.showDeleteConfirm) this.cancelDelete();
                else if (this.showNotePreview) this.closeNotePreview();
                else if (this.isOpen) this.closeModal();
            }
        };
        document.addEventListener('keydown', this._keyHandler);
    }

    disconnectedCallback() { document.removeEventListener('keydown', this._keyHandler); }
}