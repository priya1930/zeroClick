import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { AgentforceConversationClient } from "./components/AgentforceConversationClient";
import ProfileMenu from "./components/ProfileMenu";
import Sidebar from "./components/Sidebar";
import "./styles/appLayout.css";

export default function AppLayout() {
	const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
	const location = useLocation();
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
			<a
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
			</a>
			<div className="app-shell">
				<Sidebar
					collapsed={isSidebarCollapsed}
					onToggle={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
				/>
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
