import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { AgentforceConversationClient } from "./components/AgentforceConversationClient";
import ProfileMenu from "./components/ProfileMenu";
import Sidebar from "./components/Sidebar";
import "./styles/appLayout.css";

const SIDEBAR_STORAGE_KEY = "zeroclick.sidebar.collapsed";
// Phones and tablets: the sidebar always starts collapsed and opens over the page when toggled.
const SMALL_SCREEN_QUERY = "(max-width: 1023px)";

function isSmallScreen(): boolean {
	return window.matchMedia(SMALL_SCREEN_QUERY).matches;
}

// The saved preference only applies on larger screens; small screens never start expanded.
function readSidebarCollapsed(): boolean {
	if (isSmallScreen()) return true;
	try {
		const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
		if (stored !== null) return stored === "true";
	} catch {
		// Fall through to the default.
	}
	return false;
}

function writeSidebarCollapsed(collapsed: boolean): void {
	try {
		window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
	} catch {
		// Ignore unavailable storage; the toggle still works for this visit.
	}
}

export default function AppLayout() {
	const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(readSidebarCollapsed);
	const [smallScreen, setSmallScreen] = useState(isSmallScreen);
	const location = useLocation();

	// Crossing into a small screen collapses the sidebar; back on a large screen the saved choice returns.
	useEffect(() => {
		const query = window.matchMedia(SMALL_SCREEN_QUERY);
		function handleChange() {
			setSmallScreen(query.matches);
			setIsSidebarCollapsed(readSidebarCollapsed());
		}
		query.addEventListener("change", handleChange);
		return () => query.removeEventListener("change", handleChange);
	}, []);

	const sidebarOverlay = smallScreen && !isSidebarCollapsed;
	const mainContentRef = useRef<HTMLDivElement>(null);
	const previousPathname = useRef<string | null>(null);

	useEffect(() => {
		if (previousPathname.current !== null && previousPathname.current !== location.pathname) {
			const mainContent = mainContentRef.current;
			const target = mainContent?.querySelector<HTMLElement>("h1, main, [role='main']") ?? mainContent;
			if (target) {
				if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
				target.focus();
			}
		}
		previousPathname.current = location.pathname;
	}, [location.pathname]);

	return (
		<>
			{/* <a
				href="#main-content"
				onClick={(event) => {
					event.preventDefault();
					const content = mainContentRef.current;
					if (content) {
						if (!content.hasAttribute("tabindex")) content.setAttribute("tabindex", "-1");
						content.focus();
					}
				}}
				className="skip-link"
			>
				Skip to main content
			</a> */}
			<div className="app-header-salesforce"></div>
			<div className="app-shell">
				
				{/* Keeps the collapsed width in place while the sidebar opens over the page on small screens. */}
				{sidebarOverlay && <div className="app-sidebar-spacer" aria-hidden="true" />}
				<Sidebar
					collapsed={isSidebarCollapsed}
					overlay={sidebarOverlay}
					// On small screens an opened sidebar closes again once a page is chosen.
					onNavigate={() => { if (isSmallScreen()) setIsSidebarCollapsed(true); }}
					onToggle={() => setIsSidebarCollapsed((collapsed) => {
						if (!isSmallScreen()) writeSidebarCollapsed(!collapsed);
						return !collapsed;
					})}
				/>
				{sidebarOverlay && (
					<div className="app-sidebar-backdrop" role="presentation" onClick={() => setIsSidebarCollapsed(true)} />
				)}
				<div className="app-main">
					<div className="app-profile-corner">
						<ProfileMenu />
					</div>
					<div id="main-content" ref={mainContentRef}>
						<Outlet />
					</div>
				</div>
			</div>
			<AgentforceConversationClient agentId="<USER_AGENT_ID_18_CHAR_0Xx...>" />
		</>
	);
}
