import { executeGraphQL } from "./graphqlClient";

/**
 * Active Salesforce users with their profile photos, read once through the GraphQL UI API and
 * shared by every screen that shows a person (owner filter, notes, profile, settings).
 */
export type DirectoryUser = {
	id: string;
	name: string;
	title: string;
	email: string;
	userType: string;
	/** Small (64px) Salesforce profile photo; "" when the user still has the default silhouette. */
	smallPhotoUrl: string;
	/** Medium (160px) Salesforce profile photo; "" when the user still has the default silhouette. */
	photoUrl: string;
};

type Field<T> = { value?: T | null } | null | undefined;

type UserNode = {
	Id?: string;
	Name?: Field<string>;
	Title?: Field<string>;
	Email?: Field<string>;
	UserType?: Field<string>;
	SmallPhotoUrl?: Field<string>;
	MediumPhotoUrl?: Field<string>;
};

type UserDirectoryResponse = {
	uiapi?: { query?: { User?: { edges?: { node?: UserNode }[] } } };
};

const USER_DIRECTORY_QUERY = `
	query UserDirectory {
		uiapi {
			query {
				User(where: { IsActive: { eq: true } }, orderBy: { Name: { order: ASC } }, first: 200) {
					edges {
						node {
							Id
							Name { value }
							Title { value }
							Email { value }
							UserType { value }
							SmallPhotoUrl { value }
							MediumPhotoUrl { value }
						}
					}
				}
			}
		}
	}`;

/** Fired after the signed-in user changes their profile or photo, so every avatar refreshes. */
export const PROFILE_UPDATED_EVENT = "zeroclick:profile-updated";

/**
 * Salesforce serves a grey silhouette (".../profilephoto/005/T") to users without a photo; an
 * uploaded photo has its own id in the path instead. Initials look better than the silhouette.
 */
export function hasCustomPhoto(url: string | null | undefined): url is string {
	return Boolean(url) && !/\/profilephoto\/005\/[A-Z]$/.test(String(url));
}

function customPhoto(url: string | null | undefined): string {
	return hasCustomPhoto(url) ? url : "";
}

let directory: Promise<DirectoryUser[]> | null = null;

/**
 * What the signed-in user just saved. Salesforce processes new photos asynchronously and some
 * reads (Chatter "me") can briefly return older values, so every screen shows these saved values
 * straight away and keeps them until Salesforce has caught up (a few minutes at most).
 */
export type ProfileUpdate = {
	userId: string;
	name?: string;
	title?: string;
	/** Saved User fields by API name (Title, Department, Designation__c, LinkedIn__c, ...). */
	fields?: Record<string, string | undefined>;
	/** New photo (a data URL of the uploaded image), or null when the photo was removed. */
	photoUrl?: string | null;
};

const OVERRIDE_MS = 3 * 60 * 1000;
let override: (ProfileUpdate & { expires: number }) | null = null;

/** The pending saved values for this user, if any. */
export function profileOverride(userId: string | null | undefined): ProfileUpdate | null {
	if (!override || !userId || override.userId !== userId) return null;
	if (Date.now() > override.expires) {
		override = null;
		return null;
	}
	return override;
}

function withOverride(user: DirectoryUser): DirectoryUser {
	const saved = profileOverride(user.id);
	if (!saved) return user;
	const photo = saved.photoUrl === undefined ? null : saved.photoUrl ?? "";
	return {
		...user,
		name: saved.name || user.name,
		title: saved.title ?? user.title,
		...(photo === null ? {} : { smallPhotoUrl: photo, photoUrl: photo }),
	};
}

export function loadUserDirectory(refresh = false): Promise<DirectoryUser[]> {
	if (!directory || refresh) {
		directory = executeGraphQL<UserDirectoryResponse, undefined>(
			USER_DIRECTORY_QUERY,
			undefined,
			refresh ? { cacheControl: "no-cache" } : undefined
		)
			.then((data) => (data?.uiapi?.query?.User?.edges ?? [])
				.map(({ node }) => ({
					id: node?.Id ?? "",
					name: node?.Name?.value ?? "",
					title: node?.Title?.value ?? "",
					email: node?.Email?.value ?? "",
					userType: node?.UserType?.value ?? "",
					smallPhotoUrl: customPhoto(node?.SmallPhotoUrl?.value),
					photoUrl: customPhoto(node?.MediumPhotoUrl?.value),
				}))
				.filter((user) => user.id && user.name)
				.map(withOverride))
			.catch((cause: unknown) => {
				directory = null;
				throw cause;
			});
	}
	return directory;
}

/**
 * Call after the signed-in user saves their profile: records what was saved (shown immediately
 * everywhere), starts re-reading the user directory, and tells every screen to refresh now.
 */
export function notifyProfileUpdated(update?: ProfileUpdate): void {
	if (update) {
		const previous = override?.userId === update.userId ? override : null;
		override = {
			...previous,
			...update,
			fields: { ...previous?.fields, ...update.fields },
			expires: Date.now() + OVERRIDE_MS,
		};
	}
	// Start the fresh read first so listeners that await the directory get the new data.
	void loadUserDirectory(true).catch(() => undefined);
	window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
}

