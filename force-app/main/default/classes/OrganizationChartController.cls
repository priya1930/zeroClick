/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : organizationChartController
 * Author          : Hardik Sharma
 * Created Date    : Feb 2, 2026
 * Last Modified By: Hardik Sharma
 * Last Modified On: Feb 2, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Feb 2, 2026  │ Hardik Sharma   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */

public with sharing class OrganizationChartController {

    @AuraEnabled(cacheable=true)
    public static OrgNode getOrgTree() {

        // 1. Fetch all active users
        List<User> users = [
            SELECT Id, Name, Title, UserRole.Name, Department, ManagerId,CompanyName
            FROM User
            WHERE IsActive = true 
			AND UserRoleId != null
    		AND UserRole.Name != 'Standard User'
    		AND UserType = 'Standard'        
    		AND Name NOT IN ('Automated Process')
            ORDER BY Name
        ];

        // 2. Map users by Id
        Map<Id, OrgNode> nodeMap = new Map<Id, OrgNode>();
        for (User u : users) {
            nodeMap.put(
                u.Id,
                new OrgNode(
                    u.Id,
                    u.Name,
                    u.Title,
                    u.UserRole != null ? u.UserRole.Name : 'No Role',
                    getInitials(u.Name),
                    u.CompanyName,                                 
                    'online',
                    u.Department
                )
            );
        }

        // 3. Build hierarchy
        OrgNode root;
        List<OrgNode> topLevelNodes = new List<OrgNode>();

        for (User u : users) {
            OrgNode current = nodeMap.get(u.Id);

            if (u.ManagerId != null && nodeMap.containsKey(u.ManagerId)) {
                nodeMap.get(u.ManagerId).children.add(current);
            } else {
                // No manager = potential top-level
                topLevelNodes.add(current);
            }
        }

        // 4. Determine the "true" top-level node (CEO / Founder / Director)
        root = findTopLevelNode(topLevelNodes);

        // 5. Attach other top-level nodes under root (if multiple)
        for (OrgNode node : topLevelNodes) {
            if (node.id != root.id) {
                root.children.add(node);
            }
        }

        return root;
    }

    // Utility: get initials
    private static String getInitials(String name) {
        if (String.isBlank(name)) return '';
        List<String> parts = name.split(' ');
        return parts.size() >= 2
            ? parts[0].substring(0,1) + parts[1].substring(0,1)
            : parts[0].substring(0,1);
    }

    // Utility: pick the top-most node based on title keywords
    private static OrgNode findTopLevelNode(List<OrgNode> nodes) {
        List<String> topTitles = new List<String>{'CEO', 'Chief Executive Officer', 'Founder', 'Managing Director', 'Director'};
        for (String titleKeyword : topTitles) {
            for (OrgNode n : nodes) {
                if (n.title != null && n.title.toUpperCase().contains(titleKeyword.toUpperCase())) {
                    return n;
                }
            }
        }
        // fallback: pick the first node if none matches
        return nodes.isEmpty() ? null : nodes[0];
    }

    // OrgNode class
    public class OrgNode {
        @AuraEnabled public Id id;
        @AuraEnabled public String name;
        @AuraEnabled public String title;
        @AuraEnabled public String role;
        @AuraEnabled public String initials;
		@AuraEnabled public String companyName;
        @AuraEnabled public String status;
        @AuraEnabled public String department;
        @AuraEnabled public List<OrgNode> children;

        public OrgNode(
            Id id,
            String name,
            String title,
            String role,
            String initials,
			String companyName,
            String status,
            String department
        ) {
            this.id = id;
            this.name = name;
            this.title = title;
            this.role = role;
            this.initials = initials;
            this.status = status;
            this.department = department;
            this.children = new List<OrgNode>();
        }
    }
}