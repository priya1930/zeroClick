import { createDataSDK } from "@salesforce/platform-sdk";

export const CSV_PREVIEW_PAGE_SIZE = 5;
export const CSV_MAX_RECORDS = 50_000;
export const CSV_SAMPLE = [
	"FirstName,LastName,Email,Phone",
	"John,Doe,john@example.com,9876543210",
	"Jane,Doe,jane@example.com,9876500000",
].join("\n");

export type CsvRow = { id: number } & Record<string, string | number>;

export type BatchJob = {
	jobId: string;
	status: string;
	processed: number;
	total: number;
	errors: number;
	createdByName: string;
	createdDate: string | null;
	completedDate: string | null;
};

function getErrorMessage(payload: unknown, fallback: string): string {
	if (typeof payload === "object" && payload !== null && "message" in payload) {
		return String(payload.message);
	}
	if (typeof payload === "string" && payload) return payload;
	return fallback;
}

export async function csvImportRequest<T>(
	path: string,
	method: "GET" | "POST" = "GET",
	body?: unknown,
): Promise<T> {
	const sdk = await createDataSDK();
	if (!sdk.fetch) {
		throw new Error("Authenticated Salesforce Apex REST is unavailable in this runtime.");
	}

	const response = await sdk.fetch(`/services/apexrest/csv-import/${path}`, {
		method,
		headers: body === undefined ? undefined : { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const responseBody: unknown = await response.json().catch(() => null);
	if (!response.ok) {
		throw new Error(getErrorMessage(responseBody, `CSV import request failed (${response.status}).`));
	}
	return responseBody as T;
}

export function parseCsv(source: string): { headers: string[]; rows: CsvRow[] } {
	source = source.replace(/^\uFEFF/, "");
	const records: string[][] = [];
	let record: string[] = [];
	let field = "";
	let quoted = false;
	let quoteClosed = false;

	function pushField() {
		record.push(field.trim());
		field = "";
		quoteClosed = false;
	}

	function pushRecord() {
		pushField();
		if (record.some((value) => value.trim())) records.push(record);
		record = [];
	}

	for (let index = 0; index < source.length; index += 1) {
		const character = source[index];
		if (quoted) {
			if (character === '"' && source[index + 1] === '"') {
				field += '"';
				index += 1;
			} else if (character === '"') {
				quoted = false;
				quoteClosed = true;
			} else {
				field += character;
			}
			continue;
		}

		if (quoteClosed) {
			if (character === ",") {
				pushField();
			} else if (character === "\n" || character === "\r") {
				pushRecord();
				if (character === "\r" && source[index + 1] === "\n") index += 1;
			} else if (!/\s/.test(character)) {
				throw new Error("Unexpected characters after a quoted CSV field.");
			}
			continue;
		}

		if (character === '"') {
			if (field.trim()) throw new Error("Unexpected quote in an unquoted CSV field.");
			field = "";
			quoted = true;
		} else if (character === ",") {
			pushField();
		} else if (character === "\n" || character === "\r") {
			pushRecord();
			if (character === "\r" && source[index + 1] === "\n") index += 1;
		} else {
			field += character;
		}
	}

	if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
	if (field || record.length) pushRecord();
	if (records.length < 2) throw new Error("The CSV must include a header row and at least one data row.");

	const headers = records[0].map((header) => header.trim());
	if (headers.some((header) => !header)) throw new Error("Every CSV column needs a header.");
	if (headers.some((header) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(header))) {
		throw new Error("CSV headers must be Salesforce field API names.");
	}
	if (new Set(headers.map((header) => header.toLowerCase())).size !== headers.length) {
		throw new Error("The CSV contains duplicate column headers.");
	}

	const rows = records.slice(1).map((values, index) => {
		const row: CsvRow = { id: index + 1 };
		headers.forEach((header, columnIndex) => {
			row[header] = values[columnIndex] ?? "";
		});
		return row;
	});
	if (rows.length > CSV_MAX_RECORDS) {
		throw new Error("You can upload up to 50,000 records.");
	}
	return { headers, rows };
}

function escapeCsvField(value: string): string {
	return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function serializeCsv(headers: string[], rows: CsvRow[]): string {
	const lines = [headers.map(escapeCsvField).join(",")];
	for (const row of rows) {
		lines.push(headers.map((header) => escapeCsvField(String(row[header] ?? ""))).join(","));
	}
	return lines.join("\n");
}
