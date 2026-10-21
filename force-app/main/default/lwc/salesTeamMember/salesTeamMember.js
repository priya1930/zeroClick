import { LightningElement, api } from 'lwc';

export default class SalesTeamMember extends LightningElement {
    _manager;
    _teamMembers;

    @api
    get manager() {
        return this._manager;
    }
    set manager(value) {
        this._manager = value ? { ...value, initials: this.getInitials(value.name), initialsStyle: `background-color: ${this.generateInitialsColor(value.name)}; color: white;` } : value;
    }

    @api
    get teamMembers() {
        return this._teamMembers;
    }
    set teamMembers(value) {
        this._teamMembers = value ? value.map(member => ({ ...member, initials: this.getInitials(member.name), initialsStyle: `background-color: ${this.generateInitialsColor(member.name)}; color: white;` })) : value;
    }

    // Handle manager click
    handleManagerClick(event) {
        this.dispatchEvent(new CustomEvent('managerclick', {
            detail: { 
                managerId: this.manager.id,
                managerName: this.manager.name 
            }
        }));
    }

    // Handle team member click
    handleMemberClick(event) {
        const memberId = event.currentTarget.dataset.id;
        const member = this.teamMembers.find(m => m.id === memberId);
        
        this.dispatchEvent(new CustomEvent('memberclick', {
            detail: { 
                memberId: memberId,
                memberName: member.name,
                memberRole: member.role
            }
        }));
    }

    // Handle show organisation button
    handleShowOrganisation() {
        this.dispatchEvent(new CustomEvent('showorganisation'));
    }

    // Helper method to generate random background colors for initials
    generateInitialsColor(name) {
        const colors = [
            '#6B7280', // Gray
            '#FFC0CB', // Pink
            '#90EE90', // Light Green
            '#87CEEB', // Sky Blue
            '#FFB6C1', // Light Pink
            '#DDA0DD', // Plum
            '#F0E68C', // Khaki
            '#B0C4DE', // Light Steel Blue
            '#FFE4B5', // Moccasin
            '#E0BBE4'  // Thistle
        ];
        
        const index = name.charCodeAt(0) % colors.length;
        return colors[index];
    }

    // Helper method to get initials from name
    getInitials(name) {
        const parts = name.trim().split(' ');
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    }
}