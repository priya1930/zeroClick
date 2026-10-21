import {
	Columns3,
	PanelLeftClose,
	PanelLeftOpen,
	Settings,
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
	onToggle: () => void;
};

const navigationItems: { label: string; path: string; icon: LucideIcon }[] = [
	{ label: "Leads", path: "/", icon: UsersRound },
	{ label: "CSV Upload", path: "/csv-upload", icon: Upload },
	{ label: "Sticky Notes", path: "/sticky-notes", icon: StickyNote },
	{ label: "Kanban View", path: "/kanban", icon: Columns3 },
	{ label: "Integrations", path: "/integrations", icon: Zap },
	{ label: "Profile", path: "/profile", icon: UserRound },
	{ label: "Settings", path: "/settings", icon: Settings },
];

export default function Sidebar({ collapsed, onToggle }: SidebarProps) {
	const location = useLocation();

	return (
		<aside className={`app-sidebar${collapsed ? " is-collapsed" : ""}`}>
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
					{collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
				</button>
			</div>

			<nav className="sidebar-nav" aria-label="Main navigation">
				{navigationItems.map(({ label, path, icon: Icon }) => {
					const active = location.pathname === path;

					return (
						<Link
							key={path}
							to={path}
							className={`sidebar-link${active ? " is-active" : ""}`}
							aria-current={active ? "page" : undefined}
							title={collapsed ? label : undefined}
						>
							<Icon className="sidebar-link-icon" size={20} aria-hidden="true" />
							{!collapsed && <span>{label}</span>}
						</Link>
					);
				})}
			</nav>
		</aside>
	);
}