import { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, LogOut, Settings, UserRound } from "lucide-react";
import { Link } from "react-router";
import { getCurrentUserSummary, type CurrentUserSummary } from "../api/currentUser";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";

function initials(name: string): string {
	return name.trim().split(/\s+/).map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase() || "?";
}

/** Signed-in user's avatar, name and role with an account menu (top-right of the app header). */
export default function UserMenu() {
	const [user, setUser] = useState<CurrentUserSummary | null>(null);
	const [error, setError] = useState("");

	useEffect(() => {
		let active = true;
		getCurrentUserSummary()
			.then((summary) => {
				if (active) setUser(summary);
			})
			.catch((cause: unknown) => {
				if (active) setError(cause instanceof Error ? cause.message : "Unable to load your profile.");
			});
		return () => { active = false; };
	}, []);

	if (error) {
		return <span className="user-menu-error" role="status" title={error}>Profile unavailable</span>;
	}

	if (!user) {
		return (
			<span className="user-menu-loading" role="status" aria-label="Loading your profile">
				<span className="user-menu-skeleton is-avatar" />
				<span className="user-menu-skeleton is-text" />
			</span>
		);
	}

	const subtitle = user.role || user.title || user.profile;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger className="user-menu-trigger" aria-label={`Account menu for ${user.name}`}>
				<Avatar className="user-menu-avatar">
					{user.photoUrl && <AvatarImage src={user.photoUrl} alt="" />}
					<AvatarFallback className="user-menu-initials">{initials(user.name)}</AvatarFallback>
				</Avatar>
				<span className="user-menu-text">
					<span className="user-menu-name">{user.name}</span>
					{subtitle && <span className="user-menu-subtitle">{subtitle}</span>}
				</span>
				<ChevronDown className="user-menu-chevron" size={16} aria-hidden="true" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" sideOffset={8} className="user-menu-content">
				<DropdownMenuLabel className="user-menu-label">
					<span className="user-menu-name">{user.name}</span>
					{user.email && <span className="user-menu-subtitle">{user.email}</span>}
					{(user.title || user.role || user.profile) && (
						<span className="user-menu-subtitle">
							{[user.title, user.role, user.profile].filter(Boolean).join(" · ")}
						</span>
					)}
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link to="/profile"><UserRound size={16} aria-hidden="true" />My Profile</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link to="/settings"><Settings size={16} aria-hidden="true" />Settings</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<a href={`/lightning/r/User/${encodeURIComponent(user.id)}/view`} target="_blank" rel="noreferrer">
						<ExternalLink size={16} aria-hidden="true" />View in Salesforce
					</a>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<a href="/secur/logout.jsp"><LogOut size={16} aria-hidden="true" />Log Out</a>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
