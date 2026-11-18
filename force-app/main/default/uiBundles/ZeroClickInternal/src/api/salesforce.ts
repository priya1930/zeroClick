import { createDataSDK } from "@salesforce/platform-sdk";

type UiApiRecord = {
	attributes: { type: string };
	[key: string]: unknown;
};

type RecordErrorOutput = {
	errors?: { message?: string }[];
	fieldErrors?: Record<string, { message?: string }[]>;
};

// UI API record saves put validation-rule and field errors under `output`; the top-level message is generic.
function getRecordErrorMessages(payload: object): string[] {
	if (!("output" in payload) || typeof payload.output !== "object" || payload.output === null) return [];
	const output = payload.output as RecordErrorOutput;
	return [
		...(output.errors ?? []),
		...Object.values(output.fieldErrors ?? {}).flat(),
	].map(({ message }) => message ?? "").filter(Boolean);
}

function getErrorMessage(payload: unknown, fallback: string): string {
	if (Array.isArray(payload)) {
		const messages = payload
			.flatMap((item) => {
				if (typeof item === "object" && item !== null) {
					const details = getRecordErrorMessages(item);
					if (details.length) return details;
					if ("message" in item) return [String(item.message)];
				}
				return [];
			})
			.filter(Boolean);
		if (messages.length) return messages.join("; ");
	}

	if (typeof payload === "object" && payload !== null) {
		const details = getRecordErrorMessages(payload);
		if (details.length) return details.join("; ");
		if ("message" in payload) return String(payload.message);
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
		throw Object.assign(
			new Error(getErrorMessage(responseBody, `Salesforce request failed (${response.status}).`)),
			{ status: response.status, body: responseBody }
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
	// Apex methods declared `void` (e.g. TaskRestController's PATCH and DELETE) answer 200 with an
	// empty body: that is a success with no data. A body that is present but not JSON (such as an
	// HTML error page) is still an invalid response.
	let responseBody: unknown = null;
	const text = response.status === 204 ? "" : await response.text();
	if (text.trim()) {
		try {
			responseBody = JSON.parse(text);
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

export function settingsRequest<T>(
	path: string,
	method: "GET" | "POST",
	body?: unknown
): Promise<T> {
	return apexRestRequest("react/settings", path, method, body);
}

export function integrationRequest<T>(
	path: string,
	method: "GET" | "POST",
	body?: unknown
): Promise<T> {
	return apexRestRequest("react/integrations", path, method, body);
}

/** App name, logo, theme and sidebar links from Custom Metadata (BrandingRestController). */
export function brandingRequest<T>(): Promise<T> {
	return apexRestRequest("react/branding", "", "GET");
}

export function profileRequest<T>(path: string): Promise<T> {
	return apexRestRequest("react/profile", path, "GET");
}

/** Upload (POST) or remove (DELETE) the signed-in user's photo via ProfilePhotoRestController. */
export function profilePhotoRequest<T>(method: "POST" | "DELETE", body?: unknown): Promise<T> {
	return apexRestRequest("react/profile-photo", "", method, body);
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
