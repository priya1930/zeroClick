import { executeGraphQL } from "./graphqlClient";

export type CurrentUserSummary = {
	id: string;
	name: string;
	email: string;
	title: string;
	role: string;
	profile: string;
	photoUrl: string;
};

type GraphValue = { value?: string | null } | null | undefined;

const CURRENT_USER_SUMMARY_QUERY = `
	query CurrentUserSummary {
		uiapi {
			currentUser {
				Id
				Name { value }
				Email { value }
			}
		}
	}`;

const USER_DETAILS_QUERY = `
	query CurrentUserDetails($userId: ID) {
		uiapi {
			query {
				User(where: { Id: { eq: $userId } }, first: 1) {
					edges {
						node {
							Id
							Title @optional { value }
							SmallPhotoUrl @optional { value }
							UserRole @optional { Name { value } }
							Profile @optional { Name { value } }
						}
					}
				}
			}
		}
	}`;

// Salesforce serves a generic silhouette at .../profilephoto/005/T (or /F)
// when the user has not uploaded a photo; show initials instead.
function customPhotoUrl(url: string): string {
	return /\/profilephoto\/005\/[TF]$/.test(url) ? "" : url;
}

let currentUserPromise: Promise<CurrentUserSummary> | null = null;

async function fetchCurrentUser(): Promise<CurrentUserSummary> {
	const summary = await executeGraphQL<{
		uiapi?: { currentUser?: { Id?: string; Name?: GraphValue; Email?: GraphValue } | null };
	}, Record<string, never>>(CURRENT_USER_SUMMARY_QUERY);
	const user = summary.uiapi?.currentUser;
	if (!user?.Id) throw new Error("Salesforce did not return the signed-in user.");

	// Title, photo, role and profile are optional extras: show the name and
	// email even if the User record query is not permitted.
	const details = await executeGraphQL<{
		uiapi?: { query?: { User?: { edges?: { node: {
			Title?: GraphValue;
			SmallPhotoUrl?: GraphValue;
			UserRole?: { Name?: GraphValue } | null;
			Profile?: { Name?: GraphValue } | null;
		} }[] } } };
	}, { userId: string }>(USER_DETAILS_QUERY, { userId: user.Id })
		.then((data) => data.uiapi?.query?.User?.edges?.[0]?.node ?? null)
		.catch(() => null);

	return {
		id: user.Id,
		name: user.Name?.value ?? "",
		email: user.Email?.value ?? "",
		title: details?.Title?.value ?? "",
		role: details?.UserRole?.Name?.value ?? "",
		profile: details?.Profile?.Name?.value ?? "",
		photoUrl: customPhotoUrl(details?.SmallPhotoUrl?.value ?? ""),
	};
}

/** The signed-in Salesforce user, fetched once per page load. */
export function getCurrentUserSummary(): Promise<CurrentUserSummary> {
	currentUserPromise ??= fetchCurrentUser().catch((error: unknown) => {
		currentUserPromise = null;
		throw error;
	});
	return currentUserPromise;
}
