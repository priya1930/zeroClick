import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { Link } from "react-router";
import { uiApiRequest } from "../api/salesforce";
import "../styles/profileMenu.css";

type ChatterUser = {
	name?: string | null;
	title?: string | null;
	email?: string | null;
	photo?: { mediumPhotoUrl?: string | null; photoVersionId?: string | null } | null;
};
type Profile = { name: string; title: string; email: string; photoUrl: string };

function initials(name: string): string {
	return name.trim().split(/\s+/).map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase() || "?";
}

function Avatar({ profile, size }: { profile: Profile | null; size: "small" | "large" }) {
	const [failed, setFailed] = useState(false);
	const className = `profile-avatar is-${size}`;
	if (profile?.photoUrl && !failed) {
		return <img className={className} src={profile.photoUrl} alt="" onError={() => setFailed(true)} />;
	}
	return <span className={className} aria-hidden="true">{profile ? initials(profile.name) : ""}</span>;
}

export default function ProfileMenu() {
	const [profile, setProfile] = useState<Profile | null>(null);
	const [open, setOpen] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		let active = true;
		uiApiRequest<ChatterUser>("chatter/users/me", "GET")
			.then((user) => {
				if (!active) return;
				setProfile({
					name: user.name ?? "",
					title: user.title ?? "",
					email: user.email ?? "",
					// Users without an uploaded photo get initials instead of Salesforce's default silhouette.
					photoUrl: user.photo?.photoVersionId ? user.photo.mediumPhotoUrl ?? "" : "",
				});
			})
			.catch(() => {
				// The menu still works without user details; the header just shows a blank avatar.
			});
		return () => { active = false; };
	}, []);

	useEffect(() => {
		if (!open) return;
		function handlePointer(event: PointerEvent) {
			if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
		}
		function handleKey(event: KeyboardEvent) {
			if (event.key === "Escape") {
				setOpen(false);
				triggerRef.current?.focus();
			}
		}
		document.addEventListener("pointerdown", handlePointer);
		document.addEventListener("keydown", handleKey);
		return () => {
			document.removeEventListener("pointerdown", handlePointer);
			document.removeEventListener("keydown", handleKey);
		};
	}, [open]);

	const orgUrl = globalThis.SFDC_ENV?.orgUrl ?? "";

	return (
		<div className="profile-menu" ref={containerRef}>
			<button
				ref={triggerRef}
				type="button"
				className="profile-trigger"
				aria-haspopup="menu"
				aria-expanded={open}
				aria-label={profile?.name ? `Open profile menu for ${profile.name}` : "Open profile menu"}
				onClick={() => setOpen((current) => !current)}
			>
				<Avatar profile={profile} size="small" />
				<ChevronDown size={16} className={`profile-chevron${open ? " is-open" : ""}`} aria-hidden="true" />
			</button>

			{open && (
				<div className="profile-dropdown" role="menu" aria-label="Profile menu">
					<div className="profile-summary">
						<Avatar profile={profile} size="large" />
						<div>
							<strong>{profile?.name || "Salesforce user"}</strong>
							{profile?.title && <span className="profile-title">{profile.title}</span>}
							{profile?.email && <span className="profile-email">{profile.email}</span>}
						</div>
					</div>
					<div className="profile-divider" />
					<Link to="/profile" role="menuitem" className="profile-item" onClick={() => setOpen(false)}>
						<UserRound size={18} aria-hidden="true" />My Profile
					</Link>
					<Link to="/settings" role="menuitem" className="profile-item" onClick={() => setOpen(false)}>
						<Settings size={18} aria-hidden="true" />Settings
					</Link>
					<div className="profile-divider" />
					<a href={`${orgUrl}/secur/logout.jsp`} role="menuitem" className="profile-item">
						<LogOut size={18} aria-hidden="true" />Logout
					</a>
				</div>
			)}
		</div>
	);
}
