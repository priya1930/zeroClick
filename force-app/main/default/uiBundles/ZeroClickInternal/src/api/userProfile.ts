import { createDataSDK } from "@salesforce/platform-sdk";
import { cachedFetch } from "./queryClient";
import { profilePhotoRequest, uiApiRequest } from "./salesforce";
import { hasCustomPhoto } from "./userDirectory";

/** The signed-in user as the Chatter "me" resource returns it (only the parts the app reads). */
export type ChatterMe = {
	id: string;
	name?: string | null;
	title?: string | null;
	email?: string | null;
	photo?: {
		mediumPhotoUrl?: string | null;
		largePhotoUrl?: string | null;
		photoVersionId?: string | null;
	} | null;
};

/** The signed-in user. The sidebar, menu and pages share one request (re-read after a profile edit). */
export function loadCurrentUser(): Promise<ChatterMe> {
	return cachedFetch(["me"], () => uiApiRequest<ChatterMe>("chatter/users/me", "GET"));
}

/** The user's own photo, or "" while Salesforce still shows the default silhouette. */
export function currentUserPhoto(user: ChatterMe | null | undefined, size: "medium" | "large" = "medium"): string {
	const url = size === "large" ? user?.photo?.largePhotoUrl : user?.photo?.mediumPhotoUrl;
	return user?.photo?.photoVersionId || hasCustomPhoto(url) ? url ?? "" : "";
}

/** User fields the Edit Profile dialog offers, in display order. */
export const EDITABLE_PROFILE_FIELDS = [
	{ apiName: "FirstName", label: "First name", type: "text", required: false },
	{ apiName: "LastName", label: "Last name", type: "text", required: true },
	{ apiName: "Title", label: "Job title", type: "text", required: false },
	{ apiName: "Department", label: "Department", type: "text", required: false },
	{ apiName: "Designation__c", label: "Designation", type: "text", required: false },
	{ apiName: "Phone", label: "Phone", type: "tel", required: false },
	{ apiName: "MobilePhone", label: "Mobile", type: "tel", required: false },
	{ apiName: "LinkedIn__c", label: "LinkedIn profile", type: "url", required: false },
	{ apiName: "AboutMe", label: "About me", type: "textarea", required: false },
] as const;

export type ProfileFieldName = (typeof EDITABLE_PROFILE_FIELDS)[number]["apiName"];
export type ProfileValues = Partial<Record<ProfileFieldName, string>>;

type UserRecord = { fields: Record<string, { value?: unknown } | undefined> };

/**
 * Reads the editable fields. optionalFields skips any field this user cannot see, so the dialog
 * only shows (and later saves) fields that came back.
 */
export async function loadEditableProfile(userId: string): Promise<ProfileValues> {
	const optional = EDITABLE_PROFILE_FIELDS.map(({ apiName }) => `User.${apiName}`).join(",");
	const record = await uiApiRequest<UserRecord>(
		`ui-api/records/${encodeURIComponent(userId)}?optionalFields=${optional}`,
		"GET"
	);
	const values: ProfileValues = {};
	EDITABLE_PROFILE_FIELDS.forEach(({ apiName }) => {
		const field = record.fields[apiName];
		if (field) values[apiName] = field.value === null || field.value === undefined ? "" : String(field.value);
	});
	return values;
}

/** Saves only the fields that changed, through the UI API record endpoint. */
export async function saveProfileFields(userId: string, changes: ProfileValues): Promise<void> {
	const fields = Object.fromEntries(
		Object.entries(changes).map(([name, value]) => [name, value?.trim() ? value.trim() : null])
	);
	if (Object.keys(fields).length === 0) return;
	await uiApiRequest(`ui-api/records/${encodeURIComponent(userId)}`, "PATCH", { fields });
}

/** Largest image the user may pick; it is cropped and compressed before upload. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_SIZE = 512;

export type UploadedPhoto = {
	photoVersionId?: string | null;
	smallPhotoUrl?: string | null;
	mediumPhotoUrl?: string | null;
	largePhotoUrl?: string | null;
};

/** Thrown when the org has no photo endpoint deployed and Connect isn't reachable either. */
export class PhotoUploadUnavailableError extends Error {}

function loadImage(file: File): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const image = new Image();
		image.onload = () => {
			URL.revokeObjectURL(url);
			resolve(image);
		};
		image.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error("That file couldn't be read as an image. Try a JPG or PNG."));
		};
		image.src = url;
	});
}

/**
 * Centre-crops the image to a square (Salesforce shows photos as circles/squares), scales it to
 * 512px and compresses it to JPEG, so uploads are small (~50–150 KB) and look the same everywhere.
 */
export async function preparePhoto(file: File): Promise<Blob> {
	const image = await loadImage(file);
	const side = Math.min(image.naturalWidth, image.naturalHeight);
	if (!side) throw new Error("That image is empty. Try another photo.");
	const size = Math.min(PHOTO_SIZE, side);
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Your browser couldn't process the photo.");
	context.fillStyle = "#ffffff";
	context.fillRect(0, 0, size, size);
	context.imageSmoothingQuality = "high";
	context.drawImage(
		image,
		(image.naturalWidth - side) / 2,
		(image.naturalHeight - side) / 2,
		side,
		side,
		0,
		0,
		size,
		size
	);
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Your browser couldn't process the photo."))), "image/jpeg", 0.9);
	});
}

/** The image as a data: URL. Unlike an object URL it stays valid after the dialog closes. */
export function blobToDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(new Error("The photo couldn't be read."));
		reader.readAsDataURL(blob);
	});
}

async function blobToBase64(blob: Blob): Promise<string> {
	return (await blobToDataUrl(blob)).split(",")[1] ?? "";
}

// Apex REST answers "Could not find a match for URL" when the class isn't deployed yet.
function isMissingEndpoint(cause: unknown): boolean {
	const message = cause instanceof Error ? cause.message : String(cause);
	return /could not find a match|not found|\(404\)|invalid response/i.test(message);
}

async function connectPhotoRequest(userId: string, method: "POST" | "DELETE", photo?: Blob): Promise<UploadedPhoto> {
	const sdk = await createDataSDK();
	if (!sdk.fetch) throw new PhotoUploadUnavailableError("Salesforce is unavailable in this runtime.");
	const version = sdk.apiVersion ?? "64.0";
	let body: FormData | undefined;
	if (photo) {
		body = new FormData();
		body.append("fileUpload", photo, "profile-photo.jpg");
	}
	const response = await sdk.fetch(
		`/services/data/v${version}/connect/user-profiles/${encodeURIComponent(userId)}/photo`,
		{ method, body }
	);
	const type = response.headers.get("content-type") ?? "";
	if (response.ok && method === "DELETE") return {};
	const payload: unknown = type.includes("json") ? await response.json().catch(() => null) : null;
	if (!response.ok || !type.includes("json")) {
		const message = Array.isArray(payload)
			? payload.map((item) => (item && typeof item === "object" && "message" in item ? String(item.message) : "")).filter(Boolean).join("; ")
			: "";
		throw new PhotoUploadUnavailableError(message || "Photo upload isn't set up in this Salesforce org yet.");
	}
	return payload as UploadedPhoto;
}

/**
 * Sets the signed-in user's Salesforce profile photo from an image prepared by preparePhoto(). Uses the ZeroClick Apex endpoint
 * (ProfilePhotoRestController); falls back to the Connect API where that is served.
 */
export async function uploadProfilePhoto(userId: string, photo: Blob): Promise<UploadedPhoto> {
	try {
		return await profilePhotoRequest<UploadedPhoto>("POST", {
			fileName: "profile-photo.jpg",
			contentType: "image/jpeg",
			base64Data: await blobToBase64(photo),
		});
	} catch (cause) {
		if (!isMissingEndpoint(cause)) throw cause;
		return connectPhotoRequest(userId, "POST", photo);
	}
}

/** Removes the signed-in user's photo; Salesforce goes back to the default (initials here). */
export async function removeProfilePhoto(userId: string): Promise<void> {
	try {
		await profilePhotoRequest("DELETE");
	} catch (cause) {
		if (!isMissingEndpoint(cause)) throw cause;
		await connectPhotoRequest(userId, "DELETE");
	}
}

/** The user's own Salesforce record page, where the photo can always be changed. */
export function salesforceProfileUrl(userId: string): string {
	const orgUrl = globalThis.SFDC_ENV?.orgUrl ?? "";
	return `${orgUrl}/lightning/r/User/${encodeURIComponent(userId)}/view`;
}
