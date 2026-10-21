// import { LightningElement, track,wire,api } from 'lwc';
// import getOrgTree from '@salesforce/apex/OrganizationChartController.getOrgTree';

// export default class TreeDeeplyNested extends LightningElement {
//     items = [];

//     @wire(getOrgTree)
//     wiredOrg({ data, error }) {
//         if (data) {
//             // Apex returns ONE root → tree expects ARRAY
//             this.items = [this.mapNode(data)];
//             console.log('Tree Items:', JSON.stringify(this.items));
//         } else if (error) {
//             console.error(error);
//         }
//     }

//     mapNode(node) {
//         return {
//             label: node.name,          
//             metatext: node.role, 
//             name: node.id,             
//             expanded: true,
//             items: node.children
//                 ? node.children.map(child => this.mapNode(child))
//                 : []
//         };
//     }
// }

import { LightningElement, wire } from 'lwc';
import getOrgTree from '@salesforce/apex/OrganizationChartController.getOrgTree';
import USER_ID from '@salesforce/user/Id';

export default class TreeDeeplyNested extends LightningElement {
    items = [];
    currentUserId = USER_ID;

    @wire(getOrgTree)
    wiredOrg({ data, error }) {
        if (data) {
            this.items = [this.mapNode(data)];
            console.log('Tree Items:', JSON.stringify(this.items));
        } else if (error) {
            console.error(error);
        }
    }

    mapNode(node) {
        const isCurrentUser = node.id === this.currentUserId;

        return {
            label: isCurrentUser 
                ? `⭐ ${node.name} (You)` 
                : node.name,
            metatext: node.role,
            name: node.id,
            expanded: true, 
            items: node.children
                ? node.children.map(child => this.mapNode(child))
                : []
        };
    }
}