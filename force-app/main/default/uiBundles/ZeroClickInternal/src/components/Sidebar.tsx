import {
	Columns3,
	PanelLeftClose,
	PanelLeftOpen,
	StickyNote,
	Upload,
	UserRound,
	UsersRound,
	Zap,
	type LucideIcon,
} from "lucide-react";
import { Link, useLocation } from "react-router";

type SidebarProps = {
	collapsed: boolean;
	/** Small screens: the open sidebar floats over the page instead of pushing it aside. */
	overlay?: boolean;
	onToggle: () => void;
	/** Called when a page link is chosen. */
	onNavigate?: () => void;
};

type NavigationItem = { label: string; path: string; icon: LucideIcon };

const navigationGroups: { label: string; items: NavigationItem[] }[] = [
	{
		label: "Sales",
		items: [
			{ label: "Leads", path: "/", icon: UsersRound },
			{ label: "Kanban View", path: "/kanban", icon: Columns3 },
			{ label: "Sticky Notes", path: "/sticky-notes", icon: StickyNote },
			{ label: "CSV Upload", path: "/csv-upload", icon: Upload },
		],
	},
	{
		label: "Workspace",
		items: [
			{ label: "Profile", path: "/profile", icon: UserRound },
			{ label: "Integrations", path: "/integrations", icon: Zap },
		],
	},
];

export default function Sidebar({ collapsed, overlay = false, onToggle, onNavigate }: SidebarProps) {
	const location = useLocation();

	return (
		<aside className={`app-sidebar${collapsed ? " is-collapsed" : ""}${overlay ? " is-overlay" : ""}`}>
			<div className="sidebar-header">
				<Link to="/" className="sidebar-brand" aria-label="ZeroClick home">
					<span className="sidebar-brand-mark" aria-hidden="true">
						Z
					</span>
					{!collapsed && <span className="sidebar-brand-name">ZeroClick</span>}
				</Link>
				<button
					type="button"
					className="sidebar-toggle"
					onClick={onToggle}
					aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
					aria-expanded={!collapsed}
				>
					{collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
				</button>
			</div>

			<nav className="sidebar-nav" aria-label="Main navigation">
				{navigationGroups.map((group) => (
					<div key={group.label} className="sidebar-group">
						{!collapsed && <p className="sidebar-group-label">{group.label}</p>}
						{group.items.map(({ label, path, icon: Icon }) => {
							const active = location.pathname === path;

							return (
								<Link
									key={path}
									to={path}
									className={`sidebar-link${active ? " is-active" : ""}`}
									aria-current={active ? "page" : undefined}
									onClick={onNavigate}
								>
									<Icon className="sidebar-link-icon" size={16} aria-hidden="true" />
									{/* Collapsed, the name sits under the icon. */}
									<span className="sidebar-link-label">{label}</span>
								</Link>
							);
						})}
					</div>
				))}
			</nav>
		</aside>
	);
}
