export type LeadColumn = { apiName: string; label: string };

export const LEAD_COLUMNS: LeadColumn[] = [
	{ apiName: "Name", label: "Lead Name" },
	{ apiName: "Company", label: "Company" },
	{ apiName: "Email", label: "Email" },
	{ apiName: "Phone", label: "Phone" },
	{ apiName: "Status", label: "Status" },
	// { apiName: "LeadSource", label: "Lead Source" },
	{ apiName: "LeadScore__c", label: "Lead Score" },
	{ apiName: "Country", label: "Country" },
];

export const FIXED_LEAD_COLUMN_KEYS = ["Name", "Company"];
export const MAX_LEAD_COLUMNS = 10;
export const DEFAULT_LEAD_COLUMN_KEYS = LEAD_COLUMNS.map(({ apiName }) => apiName);

export function isValidLeadFieldName(value: unknown): value is string {
	return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]*$/.test(value);
}

export function normalizeLeadColumns(
	stored: unknown,
	availableFields: readonly LeadColumn[]
): LeadColumn[] {
	const availableByName = new Map(availableFields.map((field) => [field.apiName, field]));
	const entries = Array.isArray(stored) ? stored : [];
	const saved = entries.flatMap((entry): LeadColumn[] => {
		const apiName = typeof entry === "string"
			? entry
			: typeof entry === "object" && entry !== null && "apiName" in entry
				? String(entry.apiName)
				: "";
		if (!isValidLeadFieldName(apiName)) return [];
		const metadataField = availableByName.get(apiName);
		if (!metadataField) return [];
		const label = typeof entry === "object" && entry !== null && "label" in entry
			? String(entry.label)
			: metadataField.label;
		return [{ apiName, label: label || metadataField.label }];
	});

	const normalized = [
		...FIXED_LEAD_COLUMN_KEYS.flatMap((apiName) => {
			const field = availableByName.get(apiName);
			return field ? [field] : [];
		}),
		...saved.filter(({ apiName }) => !FIXED_LEAD_COLUMN_KEYS.includes(apiName)),
	];
	const unique = normalized.filter(
		(field, index, fields) => fields.findIndex((item) => item.apiName === field.apiName) === index
	);
	return unique.slice(0, MAX_LEAD_COLUMNS);
}

export function readLeadColumns(availableFields?: readonly LeadColumn[]): LeadColumn[] {
	try {
		const raw = localStorage.getItem("zc_lead_columns");
		if (raw === null) {
			return normalizeLeadColumns(
				DEFAULT_LEAD_COLUMN_KEYS,
				availableFields ?? LEAD_COLUMNS
			);
		}
		const stored: unknown = JSON.parse(raw);
		if (availableFields) return normalizeLeadColumns(stored, availableFields);
		const storedFields = Array.isArray(stored)
			? stored.flatMap((entry): LeadColumn[] => {
				const apiName = typeof entry === "string"
					? entry
					: typeof entry === "object" && entry !== null && "apiName" in entry
						? String(entry.apiName)
						: "";
				if (!isValidLeadFieldName(apiName)) return [];
				const label = typeof entry === "object" && entry !== null && "label" in entry
					? String(entry.label)
					: apiName;
				return [{ apiName, label }];
			})
			: [];
		const fields = [...new Map(
			[...LEAD_COLUMNS, ...storedFields].map((field) => [field.apiName, field])
		).values()];
		return normalizeLeadColumns(stored, fields);
	} catch {
		return normalizeLeadColumns(
			DEFAULT_LEAD_COLUMN_KEYS,
			availableFields ?? LEAD_COLUMNS
		);
	}
}

export function saveLeadColumns(fields: readonly LeadColumn[]): void {
	const selected = normalizeLeadColumns(fields, fields);
	localStorage.setItem("zc_lead_columns", JSON.stringify(selected));
}
