import { useEffect, useState } from "react";
import {
	Bell,
	Briefcase,
	Building2,
	Calendar,
	CircleDot,
	Columns3,
	FileText,
	Folder,
	Globe,
	LayoutDashboard,
	ListChecks,
	Mail,
	MessageSquare,
	Phone,
	Search,
	Settings,
	Star,
	StickyNote,
	Target,
	Upload,
	Users,
	UsersRound,
	Zap,
	type LucideIcon,
} from "lucide-react";
import { useBranding } from "../api/branding";
import { Link, useLocation } from "react-router";
import { PROFILE_UPDATED_EVENT, profileOverride } from "../api/userDirectory";
import { currentUserPhoto, loadCurrentUser } from "../api/userProfile";
import UserAvatar from "./UserAvatar";

type NavigationItem = { label: string; path: string; icon: LucideIcon; external?: boolean };

/** Icons an admin can name in ZeroClick Navigation Item (Icon field). Unknown names show a dot. */
const ICONS: Record<string, LucideIcon> = {
	Bell, Briefcase, Building2, Calendar, Columns3, FileText, Folder, Globe, LayoutDashboard, ListChecks,
	Mail, MessageSquare, Phone, Search, Settings, Star, StickyNote, Target, Upload, Users, UsersRound, Zap,
};

// Used until the admin's links (ZeroClick Navigation Item) have loaded, or if none are active.
const defaultNavigationItems: NavigationItem[] = [
	{ label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
	{ label: "Leads", path: "/leads", icon: UsersRound },
	{ label: "Kanban View", path: "/kanban", icon: Columns3 },
	{ label: "Sticky Notes", path: "/sticky-notes", icon: StickyNote },
	{ label: "CSV Upload", path: "/csv-upload", icon: Upload },
	// { label: "Profile", path: "/profile", icon: UserRound },
	{ label: "Integrations", path: "/integrations", icon: Zap },
];

type CurrentUser = { id: string; name: string; photoUrl: string };

/** The signed-in user's name and Salesforce photo for the avatar at the bottom of the rail. */
function useCurrentUser(): CurrentUser | null {
	const [user, setUser] = useState<CurrentUser | null>(null);
	useEffect(() => {
		let active = true;
		function load() {
			loadCurrentUser()
				.then((me) => {
					if (!active) return;
					// A just-saved photo shows straight away, before Salesforce has processed it.
					const saved = profileOverride(me.id);
					const photoUrl = saved?.photoUrl === undefined ? currentUserPhoto(me) : saved.photoUrl ?? "";
					setUser({ id: me.id, name: saved?.name || me.name || "", photoUrl });
				})
				.catch(() => {
					// The avatar falls back to initials.
				});
		}
		load();
		window.addEventListener(PROFILE_UPDATED_EVENT, load);
		return () => {
			active = false;
			window.removeEventListener(PROFILE_UPDATED_EVENT, load);
		};
	}, []);
	return user;
}

/**
 * Logo on top, then a violet rail running to the bottom of the screen: one icon per page (names
 * show as tooltips), the current page as a white tile, and the signed-in user's avatar last.
 */
export default function Sidebar() {
	const location = useLocation();
	const user = useCurrentUser();
	const branding = useBranding();
	const appName = branding?.appName || "ZeroClick";
	const navigationItems: NavigationItem[] = branding?.navigation?.length
		? branding.navigation.map((item) => ({
			label: item.label,
			path: item.path,
			icon: (item.icon && ICONS[item.icon]) || CircleDot,
			external: item.external,
		}))
		: defaultNavigationItems;
	const profileActive = location.pathname === "/profile";
	const settingsActive = location.pathname === "/settings";
	// Log out now lives on the Profile page.

	return (
		<aside className="app-sidebar" aria-label="Main navigation">
			<Link to="/" className="sidebar-brand" aria-label={`${appName} home`} title={appName}>
				{branding?.logoUrl ? (
					<img className="sidebar-brand-logo" src={branding.logoUrl} alt="" aria-hidden="true" />
				) : (
					<span className="sidebar-brand-mark" aria-hidden="true">
						{branding?.logoText || "Z"}<span>.</span>
					</span>
				)}
			</Link>

			<div className="sidebar-rail">
				<nav className="sidebar-nav">
					{navigationItems.map(({ label, path, icon: Icon, external }) => {
						if (external) {
							return (
								<a
									key={path}
									href={path}
									target="_blank"
									rel="noopener noreferrer"
									className="sidebar-link"
									aria-label={`${label} (opens in a new tab)`}
									data-tooltip={label}
								>
									<Icon className="sidebar-link-icon" size={20} strokeWidth={1.9} aria-hidden="true" />
								</a>
							);
						}
						const active = location.pathname === path;
						return (
							<Link
								key={path}
								to={path}
								className={`sidebar-link${active ? " is-active" : ""}`}
								aria-current={active ? "page" : undefined}
								aria-label={label}
								data-tooltip={label}
							>
								<Icon className="sidebar-link-icon" size={20} strokeWidth={1.9} aria-hidden="true" />
							</Link>
						);
					})}
				</nav>

				{/* Account: settings and the signed-in user (previously the top-right profile menu). */}
				<div className="sidebar-footer" role="group" aria-label="Account">
					<Link
						to="/settings"
						className={`sidebar-link${settingsActive ? " is-active" : ""}`}
						aria-current={settingsActive ? "page" : undefined}
						aria-label="Settings"
						data-tooltip="Settings"
					>
						<Settings className="sidebar-link-icon" size={20} strokeWidth={1.9} aria-hidden="true" />
					</Link>
					{/* Log out moved to the Profile page.
					<a href={logoutUrl} className="sidebar-link is-logout" aria-label="Log out" data-tooltip="Log out">
						<LogOut className="sidebar-link-icon" size={20} strokeWidth={1.9} aria-hidden="true" />
					</a> */}
				</div>

				<Link
					to="/profile"
					className={`sidebar-avatar${profileActive ? " is-active" : ""}`}
					aria-label={user?.name ? `Profile: ${user.name}` : "Profile"}
					data-tooltip={user?.name || "Profile"}
				>
					<UserAvatar name={user?.name} photoUrl={user?.photoUrl} className="sidebar-avatar-image" />
				</Link>
			</div>
		</aside>
	);
}
