/**
 * Lead action access (User_Button_Access__c hierarchy custom setting) for the
 * Settings page. Mirrors UserButtonAccessController (getTeamMembersWithFilters,
 * getAccess, updateAccess) using UI API GraphQL and UI API records, so the
 * signed-in user's own object and field permissions apply.
 *
 * Not covered: updateAccess also assigns the Create/Edit/Delete_Access_PermissionSet
 * permission sets in an @future method. PermissionSetAssignment is not exposed
 * to the UI bundle runtime, so those assignments are left unchanged.
 */
import { executeGraphQL } from "./graphqlClient";
import { uiApiRequest } from "./salesforce";

export const ACCESS_FIELDS = [
	{ key: "create", field: "Create_Access__c", label: "Create Lead" },
	{ key: "edit", field: "Edit_Access__c", label: "Edit Lead" },
	{ key: "delete", field: "Delete_Access__c", label: "Delete Lead" },
	{ key: "exportCsv", field: "Export_Access__c", label: "Export CSV" },
	{ key: "convertLead", field: "Convert_Access__c", label: "Convert Lead" },
] as const;

export type AccessKey = (typeof ACCESS_FIELDS)[number]["key"];
export type AccessState = Record<AccessKey, boolean>;

export const NO_ACCESS: AccessState = { create: false, edit: false, delete: false, exportCsv: false, convertLead: false };

export type TeamMember = {
	id: string;
	name: string;
	role: string;
	department: string;
	profileId: string;
};

export type AccessSetting = AccessState & { id: string; setupOwnerId: string };

type GraphValue<T> = { value?: T | null } | null | undefined;
type Connection<T> = { edges?: { node: T }[]; pageInfo?: { endCursor?: string | null; hasNextPage?: boolean } };

async function loadAll<T>(query: string, objectName: string, variables: Record<string, unknown>): Promise<T[]> {
	const rows: T[] = [];
	let after: string | null = null;
	for (;;) {
		const data: { uiapi?: { query?: Record<string, Connection<T> | undefined> } } = await executeGraphQL<
			{ uiapi?: { query?: Record<string, Connection<T> | undefined> } },
			Record<string, unknown>
		>(query, { ...variables, after });
		const connection: Connection<T> | undefined = data.uiapi?.query?.[objectName];
		if (!connection) throw new Error(`Salesforce returned no ${objectName} data.`);
		rows.push(...(connection.edges ?? []).map(({ node }) => node));
		if (!connection.pageInfo?.hasNextPage) return rows;
		if (!connection.pageInfo.endCursor) throw new Error(`Salesforce pagination returned no ${objectName} cursor.`);
		after = connection.pageInfo.endCursor;
	}
}

const CURRENT_USER_ID_QUERY = `
	query PermissionAssignmentCurrentUser {
		uiapi { currentUser { Id } }
	}`;

export async function getCurrentUserId(): Promise<string> {
	const data = await executeGraphQL<{ uiapi?: { currentUser?: { Id?: string } | null } }, Record<string, never>>(
		CURRENT_USER_ID_QUERY
	);
	const id = data.uiapi?.currentUser?.Id;
	if (!id) throw new Error("Salesforce did not return the signed-in user.");
	return id;
}

// Same population as UserButtonAccessController.getTeamMembersWithFilters:
// active users who report directly to the signed-in user.
const TEAM_MEMBERS_QUERY = `
	query PermissionAssignmentTeam($managerId: ID, $after: String) {
		uiapi {
			query {
				User(
					where: { ManagerId: { eq: $managerId }, IsActive: { eq: true } }
					orderBy: { Name: { order: ASC } }
					first: 200
					after: $after
				) {
					edges {
						node {
							Id
							Name { value }
							Department @optional { value }
							ProfileId { value }
							UserRole @optional { Name { value } }
						}
					}
					pageInfo { endCursor hasNextPage }
				}
			}
		}
	}`;

type TeamMemberNode = {
	Id: string;
	Name?: GraphValue<string>;
	Department?: GraphValue<string>;
	ProfileId?: GraphValue<string>;
	UserRole?: { Name?: GraphValue<string> } | null;
};

export async function getTeamMembers(managerId: string): Promise<TeamMember[]> {
	const nodes = await loadAll<TeamMemberNode>(TEAM_MEMBERS_QUERY, "User", { managerId });
	return nodes.map((node) => ({
		id: node.Id,
		name: node.Name?.value ?? "",
		role: node.UserRole?.Name?.value || "No Role",
		department: node.Department?.value || "No Department",
		profileId: node.ProfileId?.value ?? "",
	}));
}

const ACCESS_SETTINGS_QUERY = `
	query PermissionAssignmentSettings($after: String) {
		uiapi {
			query {
				User_Button_Access__c(first: 200, after: $after) {
					edges {
						node {
							Id
							SetupOwnerId { value }
							Create_Access__c { value }
							Edit_Access__c { value }
							Delete_Access__c { value }
							Export_Access__c { value }
							Convert_Access__c { value }
						}
					}
					pageInfo { endCursor hasNextPage }
				}
			}
		}
	}`;

type AccessSettingNode = { Id: string; SetupOwnerId?: GraphValue<string> } & Record<string, GraphValue<boolean>>;

export async function getAccessSettings(): Promise<AccessSetting[]> {
	const nodes = await loadAll<AccessSettingNode>(ACCESS_SETTINGS_QUERY, "User_Button_Access__c", {});
	return nodes.map((node) => ({
		id: node.Id,
		setupOwnerId: (node.SetupOwnerId as GraphValue<string>)?.value ?? "",
		...Object.fromEntries(ACCESS_FIELDS.map(({ key, field }) => [key, node[field]?.value === true])) as AccessState,
	}));
}

/**
 * Effective access for a user, resolved like User_Button_Access__c.getInstance(userId):
 * the user's own record, else their profile's record, else the org default.
 */
export function resolveAccess(settings: AccessSetting[], member: TeamMember): AccessState {
	const setting = settings.find(({ setupOwnerId }) => setupOwnerId === member.id)
		?? settings.find(({ setupOwnerId }) => member.profileId && setupOwnerId === member.profileId)
		?? settings.find(({ setupOwnerId }) => setupOwnerId.startsWith("00D"));
	if (!setting) return { ...NO_ACCESS };
	return Object.fromEntries(ACCESS_FIELDS.map(({ key }) => [key, setting[key]])) as AccessState;
}

export async function getAccessPermissions(): Promise<{ createable: boolean; updateable: boolean }> {
	const info = await uiApiRequest<{ createable?: boolean; updateable?: boolean }>(
		"ui-api/object-info/User_Button_Access__c",
		"GET"
	);
	return { createable: info.createable === true, updateable: info.updateable === true };
}

export type SaveAccessResult = { saved: string[]; failed: { userId: string; message: string }[] };

/** Writes the user-level setting for each user, like UserButtonAccessController.updateAccess. */
export async function saveAccess(
	userIds: string[],
	access: AccessState,
	settings: AccessSetting[]
): Promise<SaveAccessResult> {
	const fields = Object.fromEntries(ACCESS_FIELDS.map(({ key, field }) => [field, access[key]]));
	const results = await Promise.allSettled(userIds.map((userId) => {
		const existing = settings.find(({ setupOwnerId }) => setupOwnerId === userId);
		return existing
			? uiApiRequest(`ui-api/records/${encodeURIComponent(existing.id)}`, "PATCH", {
				fields: { ...fields, User_Id__c: userId },
			})
			: uiApiRequest("ui-api/records", "POST", {
				apiName: "User_Button_Access__c",
				fields: { ...fields, SetupOwnerId: userId, User_Id__c: userId },
			});
	}));

	return results.reduce<SaveAccessResult>((summary, result, index) => {
		if (result.status === "fulfilled") summary.saved.push(userIds[index]);
		else summary.failed.push({
			userId: userIds[index],
			message: result.reason instanceof Error ? result.reason.message : "Salesforce rejected the update.",
		});
		return summary;
	}, { saved: [], failed: [] });
}
