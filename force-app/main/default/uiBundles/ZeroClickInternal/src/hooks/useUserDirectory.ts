import { useEffect, useMemo, useState } from "react";
import { loadUserDirectory, PROFILE_UPDATED_EVENT, type DirectoryUser } from "../api/userDirectory";

/** Active Salesforce users (with photos), refreshed whenever a profile is updated. */
export function useUserDirectory() {
	const [users, setUsers] = useState<DirectoryUser[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		let active = true;
		function load() {
			loadUserDirectory()
				.then((next) => {
					if (!active) return;
					setUsers(next);
					setError("");
				})
				.catch((cause: unknown) => {
					if (!active) return;
					console.error("Error loading Salesforce users:", cause);
					setError(cause instanceof Error ? cause.message : "Unable to load Salesforce users.");
				})
				.finally(() => {
					if (active) setLoading(false);
				});
		}
		load();
		window.addEventListener(PROFILE_UPDATED_EVENT, load);
		return () => {
			active = false;
			window.removeEventListener(PROFILE_UPDATED_EVENT, load);
		};
	}, []);

	const byId = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
	return { users, byId, loading, error };
}
