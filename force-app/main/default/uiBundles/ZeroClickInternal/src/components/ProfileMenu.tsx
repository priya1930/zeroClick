import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Settings, UserRound, UserRoundPen } from "lucide-react";
import { Link } from "react-router";
import { PROFILE_UPDATED_EVENT, profileOverride } from "../api/userDirectory";
import { currentUserPhoto, loadCurrentUser } from "../api/userProfile";
import EditProfileDialog from "./EditProfileDialog";
import UserAvatar from "./UserAvatar";
import "../styles/profileMenu.css";

type Profile = { id: string; name: string; title: string; email: string; photoUrl: string };

// Values the user has just saved win over a re-read that Salesforce hasn't caught up with yet.
function withSaved(profile: Profile): Profile {
	const saved = profileOverride(profile.id);
	if (!saved) return profile;
	return {
		...profile,
		name: saved.name || profile.name,
		title: saved.title ?? profile.title,
		photoUrl: saved.photoUrl === undefined ? profile.photoUrl : saved.photoUrl ?? "",
	};
}

function Avatar({ profile, size }: { profile: Profile | null; size: "small" | "large" }) {
	const className = `profile-avatar is-${size}`;
	// Your photo when you have one, otherwise a person icon (not initials).
	return <UserAvatar name={profile?.name} photoUrl={profile?.photoUrl} className={className} fallback="icon" />;
}

export default function ProfileMenu() {
	const [profile, setProfile] = useState<Profile | null>(null);
	const [open, setOpen] = useState(false);
	const [editing, setEditing] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		let active = true;
		function load() {
			loadCurrentUser()
				.then((user) => {
					if (!active) return;
					setProfile(withSaved({
						id: user.id,
						name: user.name ?? "",
						title: user.title ?? "",
						email: user.email ?? "",
						// Users without an uploaded photo get initials instead of Salesforce's default silhouette.
						photoUrl: currentUserPhoto(user),
					}));
				})
				.catch(() => {
					// The menu still works without user details; the header just shows a blank avatar.
				});
		}
		// After a save anywhere in the app: show the saved values now, then re-read from Salesforce.
		function refresh() {
			setProfile((current) => (current ? withSaved(current) : current));
			load();
		}
		load();
		window.addEventListener(PROFILE_UPDATED_EVENT, refresh);
		return () => {
			active = false;
			window.removeEventListener(PROFILE_UPDATED_EVENT, refresh);
		};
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
					<button type="button" role="menuitem" className="profile-item" disabled={!profile}
						onClick={() => { setOpen(false); setEditing(true); }}>
						<UserRoundPen size={18} aria-hidden="true" />Edit profile
					</button>
					<Link to="/settings" role="menuitem" className="profile-item" onClick={() => setOpen(false)}>
						<Settings size={18} aria-hidden="true" />Settings
					</Link>
					<div className="profile-divider" />
					<a href={`${orgUrl}/secur/logout.jsp`} role="menuitem" className="profile-item">
						<LogOut size={18} aria-hidden="true" />Logout
					</a>
				</div>
			)}

			{editing && profile && (
				<EditProfileDialog userId={profile.id} name={profile.name} photoUrl={profile.photoUrl}
					onClose={() => { setEditing(false); triggerRef.current?.focus(); }} />
			)}
		</div>
	);
}
