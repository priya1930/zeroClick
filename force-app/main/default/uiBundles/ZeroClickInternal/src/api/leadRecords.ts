/**
 * Lead record access for the Lead table actions and hover cards.
 * Uses UI API (records + object-info) and UI API GraphQL, so Salesforce
 * enforces object/field permissions, sharing, validation rules and triggers.
 */
import { executeGraphQL } from "./graphqlClient";
import { SalesforceRequestError, uiApiRequest } from "./salesforce";

export type LeadFieldInfo = {
	apiName: string;
	label: string;
	dataType: string;
	length: number;
	required: boolean;
	createable: boolean;
	updateable: boolean;
};

export type LeadObjectInfo = {
	createable: boolean;
	updateable: boolean;
	deletable: boolean;
	defaultRecordTypeId: string;
	fields: Record<string, LeadFieldInfo>;
};

export type PicklistValue = { label: string; value: string };
export type LeadPicklists = Record<string, { values: PicklistValue[]; defaultValue: string | null }>;

export type LeadRecord = {
	id: string;
	recordTypeId: string | null;
	lastModifiedDate: string | null;
	fields: Record<string, string | number | boolean | null>;
};

/** Fields offered by the Create / Edit Lead form, in display order. */
export const LEAD_FORM_FIELDS = [
	"Salutation",
	"FirstName",
	"LastName",
	"Company",
	"Title",
	"Email",
	"Phone",
	"MobilePhone",
	"Website",
	"Status",
	"LeadSource",
	"Industry",
	"Rating",
	"NumberOfEmployees",
	"AnnualRevenue",
	"Description",
] as const;

let objectInfoPromise: Promise<LeadObjectInfo> | null = null;
const picklistPromises = new Map<string, Promise<LeadPicklists>>();

export function getLeadObjectInfo(): Promise<LeadObjectInfo> {
	objectInfoPromise ??= uiApiRequest<LeadObjectInfo>("ui-api/object-info/Lead", "GET").catch((error: unknown) => {
		objectInfoPromise = null;
		throw error;
	});
	return objectInfoPromise;
}

export function getLeadPicklists(recordTypeId: string): Promise<LeadPicklists> {
	let promise = picklistPromises.get(recordTypeId);
	if (!promise) {
		promise = uiApiRequest<{
			picklistFieldValues?: Record<string, {
				values?: PicklistValue[];
				defaultValue?: { value?: string } | null;
			}>;
		}>(`ui-api/object-info/Lead/picklist-values/${encodeURIComponent(recordTypeId)}`, "GET")
			.then((response) => Object.fromEntries(
				Object.entries(response.picklistFieldValues ?? {}).map(([field, picklist]) => [field, {
					values: (picklist.values ?? []).map(({ label, value }) => ({ label, value })),
					defaultValue: picklist.defaultValue?.value ?? null,
				}])
			))
			.catch((error: unknown) => {
				picklistPromises.delete(recordTypeId);
				throw error;
			});
		picklistPromises.set(recordTypeId, promise);
	}
	return promise;
}

type UiApiRecordResponse = {
	id: string;
	recordTypeId?: string | null;
	lastModifiedDate?: string | null;
	fields?: Record<string, { value?: string | number | boolean | null } | undefined>;
};

function asLeadRecord(response: UiApiRecordResponse): LeadRecord {
	return {
		id: response.id,
		recordTypeId: response.recordTypeId ?? null,
		lastModifiedDate: response.lastModifiedDate ?? null,
		fields: Object.fromEntries(
			Object.entries(response.fields ?? {}).map(([field, data]) => [field, data?.value ?? null])
		),
	};
}

export async function getLeadRecord(leadId: string, fieldNames: readonly string[]): Promise<LeadRecord> {
	// optionalFields: fields the user cannot read are omitted instead of failing the request.
	const optionalFields = fieldNames.map((field) => `Lead.${field}`).join(",");
	const response = await uiApiRequest<UiApiRecordResponse>(
		`ui-api/records/${encodeURIComponent(leadId)}?optionalFields=${encodeURIComponent(optionalFields)}`,
		"GET"
	);
	return asLeadRecord(response);
}

export async function createLead(fields: Record<string, unknown>): Promise<LeadRecord> {
	const response = await uiApiRequest<UiApiRecordResponse>("ui-api/records", "POST", { apiName: "Lead", fields });
	return asLeadRecord(response);
}

/**
 * Updates a Lead. When `lastModifiedDate` is given, Salesforce rejects the
 * update with 412 if the record changed after it was read (see isConflictError).
 */
export async function updateLead(
	leadId: string,
	fields: Record<string, unknown>,
	lastModifiedDate?: string | null
): Promise<LeadRecord> {
	const response = await uiApiRequest<UiApiRecordResponse>(
		`ui-api/records/${encodeURIComponent(leadId)}`,
		"PATCH",
		{ fields },
		lastModifiedDate ? { "If-Unmodified-Since": new Date(lastModifiedDate).toUTCString() } : undefined
	);
	return asLeadRecord(response);
}

export function isConflictError(error: unknown): boolean {
	return error instanceof SalesforceRequestError && error.status === 412;
}

export type LeadInsights = {
	id: string;
	name: string;
	company: string;
	title: string;
	email: string;
	phone: string;
	status: string;
	ownerName: string;
	industry: string;
	website: string;
	description: string;
	employees: number | null;
	workforceSize: number | null;
	annualRevenue: number | null;
	productInterest: string;
	technology: string;
	city: string;
	state: string;
	country: string;
	leadScore: number | null;
	leadCategory: string;
	nextActions: string;
	missingParameters: string;
	conversionStrategy: string;
};

// Same fields the LWC hover cards read: companyInformation (row data) and
// zeroClickLeadScoreSlider (row data + LeadController.getLeadAIData).
const LEAD_INSIGHTS_QUERY = `
	query LeadInsights($leadId: ID) {
		uiapi {
			query {
				Lead(where: { Id: { eq: $leadId } }, first: 1) {
					edges {
						node {
							Id
							Name @optional { value }
							Company @optional { value }
							Title @optional { value }
							Email @optional { value }
							Phone @optional { value }
							Status @optional { value }
							Industry @optional { value }
							Website @optional { value }
							Description @optional { value }
							NumberOfEmployees @optional { value }
							Workforce_Size__c @optional { value }
							AnnualRevenue @optional { value }
							ProductInterest__c @optional { value }
							Technology__c @optional { value }
							City @optional { value }
							State @optional { value }
							State__c @optional { value }
							Country @optional { value }
							Country_Name__c @optional { value }
							LeadScore__c @optional { value }
							Lead_Category__c @optional { value }
							Next__c @optional { value }
							Missing_Parameters__c @optional { value }
							Conversion_Strategy__c @optional { value }
							Owner {
								... on User { Name { value } }
								... on Group { Name { value } }
							}
						}
					}
				}
			}
		}
	}`;

type GraphValue = { value?: string | number | null } | null | undefined;

function text(field: GraphValue): string {
	const value = field?.value;
	return value === null || value === undefined ? "" : String(value);
}

function number(field: GraphValue): number | null {
	const value = field?.value;
	if (value === null || value === undefined || value === "") return null;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}

export async function getLeadInsights(leadId: string): Promise<LeadInsights> {
	const data = await executeGraphQL<{
		uiapi?: { query?: { Lead?: { edges?: { node: Record<string, GraphValue> & { Id: string; Owner?: { Name?: GraphValue } | null } }[] } } };
	}, { leadId: string }>(LEAD_INSIGHTS_QUERY, { leadId });
	const node = data.uiapi?.query?.Lead?.edges?.[0]?.node;
	if (!node) throw new Error("This Lead is no longer available or you do not have access to it.");

	return {
		id: node.Id,
		name: text(node.Name),
		company: text(node.Company),
		title: text(node.Title),
		email: text(node.Email),
		phone: text(node.Phone),
		status: text(node.Status),
		ownerName: text(node.Owner?.Name),
		industry: text(node.Industry),
		website: text(node.Website),
		description: text(node.Description),
		employees: number(node.NumberOfEmployees),
		workforceSize: number(node.Workforce_Size__c),
		annualRevenue: number(node.AnnualRevenue),
		productInterest: text(node.ProductInterest__c),
		technology: text(node.Technology__c),
		city: text(node.City),
		state: text(node.State__c) || text(node.State),
		country: text(node.Country_Name__c) || text(node.Country),
		leadScore: number(node.LeadScore__c),
		leadCategory: text(node.Lead_Category__c),
		nextActions: text(node.Next__c),
		missingParameters: text(node.Missing_Parameters__c),
		conversionStrategy: text(node.Conversion_Strategy__c),
	};
}
