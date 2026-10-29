import { createDataSDK } from "@salesforce/platform-sdk";

type UiApiRecord = {
	attributes: { type: string };
	[key: string]: unknown;
};

/** Error thrown for a failed Salesforce request; keeps the HTTP status and parsed body. */
export class SalesforceRequestError extends Error {
	status: number;
	body: unknown;

	constructor(message: string, status: number, body: unknown) {
		super(message);
		this.name = "SalesforceRequestError";
		this.status = status;
		this.body = body;
	}
}

/** Field-level errors from a UI API record response (`output.fieldErrors`), keyed by field API name. */
export function getFieldErrors(error: unknown): Record<string, string> {
	if (!(error instanceof SalesforceRequestError)) return {};
	const output = (error.body as { output?: { fieldErrors?: Record<string, { message?: string }[]> } } | null)?.output;
	return Object.fromEntries(
		Object.entries(output?.fieldErrors ?? {}).map(([field, errors]) => [
			field,
			errors.map(({ message }) => message).filter(Boolean).join(" "),
		])
	);
}

// UI API record errors put the useful text in output.errors / output.fieldErrors;
// the top-level message is a generic "An error occurred..." string.
function getRecordOutputMessages(payload: unknown): string[] {
	if (typeof payload !== "object" || payload === null || !("output" in payload)) return [];
	const output = (payload as { output?: unknown }).output as {
		errors?: { message?: string }[];
		fieldErrors?: Record<string, { message?: string; fieldLabel?: string }[]>;
	} | null;
	if (!output) return [];
	const messages = (output.errors ?? []).map(({ message }) => message ?? "");
	for (const errors of Object.values(output.fieldErrors ?? {})) {
		for (const { message, fieldLabel } of errors) {
			if (message) messages.push(fieldLabel ? `${fieldLabel}: ${message}` : message);
		}
	}
	return messages.filter(Boolean);
}

function getErrorMessage(payload: unknown, fallback: string): string {
	const recordMessages = getRecordOutputMessages(payload);
	if (recordMessages.length) return recordMessages.join("; ");

	if (Array.isArray(payload)) {
		const messages = payload
			.map((item) => {
				if (typeof item === "object" && item !== null && "message" in item) {
					return String(item.message);
				}
				return "";
			})
			.filter(Boolean);
		if (messages.length) return messages.join("; ");
	}

	if (typeof payload === "object" && payload !== null && "message" in payload) {
		return String(payload.message);
	}

	return fallback;
}

export async function uiApiRequest<T>(
	path: string,
	method: "GET" | "POST" | "PATCH" | "DELETE",
	body?: unknown,
	extraHeaders?: Record<string, string>
): Promise<T> {
	const sdk = await createDataSDK();
	if (!sdk.fetch) {
		throw new Error("Salesforce UI API is unavailable in this runtime.");
	}

	const version = sdk.apiVersion ?? "64.0";
	const headers = {
		...(body === undefined ? {} : { "Content-Type": "application/json" }),
		...extraHeaders,
	};
	const response = await sdk.fetch(
		`/services/data/v${version}/${path.replace(/^\/+/, "")}`,
		{
			method,
			headers: Object.keys(headers).length ? headers : undefined,
			body: body === undefined ? undefined : JSON.stringify(body),
		}
	);
	let responseBody: unknown = null;
	if (response.status !== 204) {
		try {
			responseBody = await response.json();
		} catch {
			if (response.ok) {
				throw new Error(`Salesforce returned an invalid response (${response.status}).`);
			}
		}
	}

	if (!response.ok) {
		throw new SalesforceRequestError(
			getErrorMessage(responseBody, `Salesforce request failed (${response.status}).`),
			response.status,
			responseBody
		);
	}

	if (method === "GET" && responseBody === null) {
		throw new Error(`Salesforce returned an empty response for GET (${response.status}).`);
	}

	return responseBody as T;
}

async function apexRestRequest<T>(
	resource: string,
	path: string,
	method: "GET" | "POST" | "PATCH" | "DELETE",
	body?: unknown
): Promise<T> {
	const sdk = await createDataSDK();
	if (!sdk.fetch) {
		throw new Error("Authenticated Salesforce Apex REST is unavailable in this runtime.");
	}

	const response = await sdk.fetch(`/services/apexrest/${resource}/${path.replace(/^\/+/, "")}`, {
		method,
		headers: body === undefined ? undefined : { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	let responseBody: unknown = null;
	if (response.status !== 204) {
		try {
			responseBody = await response.json();
		} catch {
			if (response.ok) {
				throw new Error(`Salesforce Apex REST returned an invalid response (${response.status}).`);
			}
		}
	}
	if (!response.ok) {
		throw new SalesforceRequestError(
			getErrorMessage(responseBody, `Salesforce Apex REST request failed (${response.status}).`),
			response.status,
			responseBody
		);
	}
	if (method === "GET" && responseBody === null) {
		throw new Error(`Salesforce Apex REST returned an empty response (${response.status}).`);
	}

	return responseBody as T;
}

export function taskRestRequest<T>(
	path: string,
	method: "GET" | "POST" | "PATCH" | "DELETE",
	body?: unknown
): Promise<T> {
	return apexRestRequest("react/tasks", path, method, body);
}

export function leadActionRequest<T>(
	path: string,
	method: "GET" | "POST",
	body?: unknown
): Promise<T> {
	return apexRestRequest("react/leads/actions", path, method, body);
}

export function asCompositeRecord(
	objectApiName: string,
	fields: Record<string, unknown>
): UiApiRecord {
	return {
		attributes: { type: objectApiName },
		...fields,
	};
}
