import { createDataSDK } from "@salesforce/platform-sdk";

type UiApiRecord = {
	attributes: { type: string };
	[key: string]: unknown;
};

function getErrorMessage(payload: unknown, fallback: string): string {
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
	body?: unknown
): Promise<T> {
	const sdk = await createDataSDK();
	if (!sdk.fetch) {
		throw new Error("Salesforce UI API is unavailable in this runtime.");
	}

	const version = sdk.apiVersion ?? "64.0";
	const response = await sdk.fetch(
		`/services/data/v${version}/${path.replace(/^\/+/, "")}`,
		{
			method,
			headers: body === undefined ? undefined : { "Content-Type": "application/json" },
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
		throw new Error(getErrorMessage(responseBody, `Salesforce request failed (${response.status}).`));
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
		throw new Error(getErrorMessage(responseBody, `Salesforce Apex REST request failed (${response.status}).`));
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
