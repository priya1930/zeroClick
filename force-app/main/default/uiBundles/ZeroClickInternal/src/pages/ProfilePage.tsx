import { useEffect, useState } from "react";
import { BadgeCheck, Briefcase, Check, ChevronDown, ChevronRight, IdCard, Mail, MapPin, MessageSquare, Users } from "lucide-react";
import { profileRequest, uiApiRequest } from "../api/salesforce";
import "./WorkspacePages.css";
import "./ProfilePage.css";

type RecordField<T> = { value?: T | null; displayValue?: string | null } | undefined;
type UserRecord = { fields: Record<string, RecordField<unknown>> };
type ChatterUser = { id: string; photo?: { mediumPhotoUrl?: string | null; photoVersionId?: string | null } | null };
type AgentStats = {
	leads?: number | null;
	deals?: number | null;
	revenue?: number | null;
	linkedIn?: string | null;
	startWorkingHours?: string | null;
	endingWorkingHours?: string | number | null;
};
type Person = { id: string; name: string; role?: string | null };
type RoleUser = { id: string; name: string; title?: string | null };
type RoleNode = { id: string; name: string; users: RoleUser[]; children: RoleNode[] };
type RoleTree = { roots: RoleNode[]; currentUserRoleId?: string | null };
type Profile = {
	id: string;
	name: string;
	email: string;
	jobTitle: string;
	department: string;
	designation: string;
	employeeId: string;
	workLocation: string;
	photoUrl: string;
	manager: Person | null;
};
type Tab = "summary" | "contact" | "organisation";

// Same User fields the salesAgentProfile LWC reads; optionalFields skips any this user can't see.
const USER_FIELDS = [
	"Name", "Title", "Department", "Email", "ManagerId", "Manager.Name", "Manager.Title",
	"LinkedIn__c", "Designation__c", "UserId__c", "Country",
].map((field) => `User.${field}`).join(",");

const INITIALS_COLORS = ["#6B7280", "#FFC0CB", "#90EE90", "#87CEEB", "#FFB6C1", "#DDA0DD", "#F0E68C", "#B0C4DE", "#FFE4B5", "#E0BBE4"];

function text(field: RecordField<unknown>): string {
	return field?.value === null || field?.value === undefined ? "" : String(field.value);
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/);
	return (parts.length >= 2 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
}

function formatTime(hours: number, minutes: number): string {
	return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

// Start is a DateTime (ISO string); end is a Time field, which arrives as "HH:mm:ss.SSSZ" or milliseconds since midnight.
function workHours(start?: string | null, end?: string | number | null): string {
	const startText = start ? formatTime(Number(start.substring(11, 13)), Number(start.substring(14, 16))) : "";
	let endText = "";
	if (typeof end === "number") {
		endText = formatTime(Math.floor(end / 3600000), Math.floor((end % 3600000) / 60000));
	} else if (end) {
		endText = formatTime(Number(end.substring(0, 2)), Number(end.substring(3, 5)));
	}
	return [startText, endText].filter(Boolean).join(" - ");
}

function formatRevenue(value?: number | null): string {
	return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value ?? 0);
}

function PersonAvatar({ name, size = "medium" }: { name: string; size?: "medium" | "large" }) {
	const color = INITIALS_COLORS[name.charCodeAt(0) % INITIALS_COLORS.length] ?? INITIALS_COLORS[0];
	return (
		<span className={`agent-person-avatar is-${size}`} style={{ background: color }} aria-hidden="true">
			{initials(name)}
		</span>
	);
}

function InfoItem({ icon: Icon, label, value, href }: {
	icon: typeof Mail;
	label: string;
	value: string;
	href?: string;
}) {
	return (
		<div className="agent-info-item">
			<Icon size={22} className="agent-info-icon" aria-hidden="true" />
			<div>
				<div className="agent-info-label">{label}</div>
				{value && href ? <a href={href} className="agent-info-value">{value}</a> : <div className="agent-info-value">{value || "—"}</div>}
			</div>
		</div>
	);
}

// One Salesforce role (UserRole) with the people in it; sub-roles nest underneath.
function RoleTreeNode({ node, currentUserId, currentRoleId, depth = 0 }: {
	node: RoleNode;
	currentUserId: string;
	currentRoleId: string;
	depth?: number;
}) {
	const [expanded, setExpanded] = useState(true);
	const isYourRole = node.id === currentRoleId;
	const hasContent = node.children.length > 0;
	return (
		<li role="treeitem" aria-expanded={hasContent ? expanded : undefined}>
			<div className={`agent-tree-row${isYourRole ? " is-you" : ""}`} style={{ paddingLeft: depth * 24 + 8 }}>
				{hasContent ? (
					<button type="button" className="agent-tree-toggle" onClick={() => setExpanded((open) => !open)}
						aria-label={expanded ? `Collapse ${node.name}` : `Expand ${node.name}`}>
						{expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
					</button>
				) : <span className="agent-tree-spacer" aria-hidden="true" />}
				<span className="agent-tree-role-name">{node.name}</span>
				{isYourRole && <span className="agent-tree-badge">Your role</span>}
			</div>
			<div className="agent-tree-people" style={{ paddingLeft: depth * 24 + 36 }}>
				{node.users.length === 0 && <span className="agent-tree-empty">No users in this role</span>}
				{node.users.map((user) => (
					<span key={user.id} className={`agent-tree-person${user.id === currentUserId ? " is-you" : ""}`}>
						<PersonAvatar name={user.name} />
						<span>
							<strong>{user.id === currentUserId ? `⭐ ${user.name} (You)` : user.name}</strong>
							{user.title && <small>{user.title}</small>}
						</span>
					</span>
				))}
			</div>
			{expanded && hasContent && (
				<ul role="group">
					{node.children.map((child) => (
						<RoleTreeNode key={child.id} node={child} currentUserId={currentUserId} currentRoleId={currentRoleId} depth={depth + 1} />
					))}
				</ul>
			)}
		</li>
	);
}

export default function ProfilePage() {
	const [profile, setProfile] = useState<Profile | null>(null);
	const [stats, setStats] = useState<AgentStats | null>(null);
	const [team, setTeam] = useState<Person[]>([]);
	const [roleTree, setRoleTree] = useState<RoleTree | null>(null);
	const [orgError, setOrgError] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(true);
	const [tab, setTab] = useState<Tab>("summary");

	useEffect(() => {
		let active = true;

		async function load() {
			try {
				const me = await uiApiRequest<ChatterUser>("chatter/users/me", "GET");
				const [record, agentStats] = await Promise.all([
					uiApiRequest<UserRecord>(`ui-api/records/${encodeURIComponent(me.id)}?optionalFields=${USER_FIELDS}`, "GET"),
					profileRequest<AgentStats>("stats").catch(() => null),
				]);
				const fields = record.fields;
				const managerFields = (fields.Manager?.value as UserRecord | null | undefined)?.fields;
				const managerId = text(fields.ManagerId);
				const manager = managerId ? { id: managerId, name: text(managerFields?.Name), role: text(managerFields?.Title) } : null;
				if (!active) return;
				setProfile({
					id: me.id,
					name: text(fields.Name),
					email: text(fields.Email),
					jobTitle: text(fields.Title),
					department: text(fields.Department),
					designation: text(fields.Designation__c),
					employeeId: text(fields.UserId__c),
					workLocation: text(fields.Country),
					photoUrl: me.photo?.photoVersionId ? me.photo.mediumPhotoUrl ?? "" : "",
					manager,
				});
				setStats(agentStats);
				if (manager) {
					const members = await profileRequest<Person[]>(`team?managerId=${encodeURIComponent(manager.id)}`).catch(() => []);
					if (active) setTeam(members ?? []);
				}
			} catch (cause) {
				if (active) setError(cause instanceof Error ? cause.message : "Unable to load your profile.");
			} finally {
				if (active) setLoading(false);
			}
		}

		void load();
		return () => { active = false; };
	}, []);

	useEffect(() => {
		if (tab !== "organisation" || roleTree || orgError) return;
		let active = true;
		profileRequest<RoleTree>("role-tree")
			.then((tree) => { if (active) setRoleTree(tree); })
			.catch((cause) => { if (active) setOrgError(cause instanceof Error ? cause.message : "Unable to load the role hierarchy."); });
		return () => { active = false; };
	}, [tab, roleTree, orgError]);

	if (loading) {
		return <main className="workspace-page"><p className="workspace-state" role="status">Loading profile…</p></main>;
	}
	if (error || !profile) {
		return (
			<main className="workspace-page">
				<div className="workspace-error" role="alert">
					<div><strong>Unable to complete this request.</strong><p>{error}</p></div>
				</div>
			</main>
		);
	}

	const hours = workHours(stats?.startWorkingHours, stats?.endingWorkingHours);
	const linkedIn = stats?.linkedIn ? (stats.linkedIn.startsWith("http") ? stats.linkedIn : `https://${stats.linkedIn}`) : "";

	return (
		<main className="workspace-page agent-profile">
			<header className="workspace-heading">
				<h1>Profile</h1>
			</header>
			<section className="workspace-card agent-header">
				<div className="agent-header-body">
					<div className="agent-identity">
						<span className="agent-avatar-shell">
							{profile.photoUrl
								? <img src={profile.photoUrl} alt="" className="agent-avatar" />
								: <span className="agent-avatar agent-avatar-initials" aria-hidden="true">{initials(profile.name)}</span>}
							<span className="agent-status-dot" aria-hidden="true" />
						</span>
						<div>
							<h2>{profile.name}</h2>
							<p className="agent-available"><span aria-hidden="true"><Check size={11} strokeWidth={3} /></span>Available Now</p>
							{hours && <p className="workspace-muted agent-hours">Work hours {hours}</p>}
						</div>
					</div>
					<div className="agent-actions">
						<a className="agent-action is-primary" href={profile.email ? `mailto:${profile.email}` : undefined} title="Message" aria-label="Message">
							<MessageSquare size={18} aria-hidden="true" />
						</a>
						{linkedIn ? (
							<a className="agent-action" href={linkedIn} target="_blank" rel="noopener noreferrer" title="LinkedIn" aria-label="LinkedIn profile">in</a>
						) : (
							<span className="agent-action is-disabled" title="No LinkedIn profile" aria-hidden="true">in</span>
						)}
					</div>
				</div>
				<div className="agent-stats">
					<div><strong>{stats?.leads ?? 0}</strong><span>Leads</span></div>
					<div><strong>{stats?.deals ?? 0}</strong><span>Deals</span></div>
					<div><strong>{formatRevenue(stats?.revenue)}</strong><span>Revenue</span></div>
				</div>
			</section>

			<div className="agent-tabs" role="tablist">
				{([["summary", "Profile Summary"], ["contact", "Contact Details"], ["organisation", "Organisation"]] as const).map(([id, label]) => (
					<button key={id} type="button" role="tab" aria-selected={tab === id}
						className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>
						{label}
					</button>
				))}
			</div>

			{tab === "summary" && (
				<>
					<section className="workspace-card agent-card">
						<div className="agent-info-grid">
							<InfoItem icon={IdCard} label="ID" value={profile.employeeId} />
							<InfoItem icon={BadgeCheck} label="Designation" value={profile.designation} />
							<InfoItem icon={Briefcase} label="Job title" value={profile.jobTitle} />
							<InfoItem icon={Users} label="Department" value={profile.department} />
						</div>
						<button type="button" className="workspace-link-button agent-more" onClick={() => setTab("contact")}>
							Show more contact information
						</button>
					</section>

					{profile.manager && (
						<section className="workspace-card agent-card">
							<h2>Organisation</h2>
							<h3 className="agent-subtitle">Manager</h3>
							<div className="agent-person">
								<PersonAvatar name={profile.manager.name} />
								<div><strong>{profile.manager.name}</strong><span>{profile.manager.role}</span></div>
							</div>
							<h3 className="agent-subtitle">You work with</h3>
							<div className="agent-team-grid">
								{team.map((member) => (
									<div key={member.id} className="agent-person">
										<PersonAvatar name={member.name} />
										<div><strong>{member.name}</strong><span>{member.role}</span></div>
									</div>
								))}
								{team.length === 0 && <p className="workspace-muted">No team members found.</p>}
							</div>
							<button type="button" className="workspace-button" onClick={() => setTab("organisation")}>Show organisation</button>
						</section>
					)}
				</>
			)}

			{tab === "contact" && (
				<section className="workspace-card agent-card">
					<h2>Contact information</h2>
					<div className="agent-info-grid">
						<InfoItem icon={Mail} label="Email" value={profile.email} href={`mailto:${profile.email}`} />
						<InfoItem icon={MessageSquare} label="Chat" value="" />
						<InfoItem icon={MapPin} label="Work location" value={profile.workLocation} />
						<InfoItem icon={Users} label="Department" value={profile.department} />
					</div>
				</section>
			)}

			{tab === "organisation" && (
				<section className="workspace-card agent-card">
					<h2>Role hierarchy</h2>
					{orgError ? <p className="workspace-muted" role="alert">{orgError}</p>
						: !roleTree ? <p className="workspace-muted" role="status">Loading role hierarchy…</p>
							: (
								<>
									{!roleTree.currentUserRoleId && <p className="workspace-muted">You don't have a Salesforce role assigned yet.</p>}
									{roleTree.roots.length === 0
										? <p className="workspace-muted">No roles are set up in Salesforce.</p>
										: (
											<ul className="agent-tree" role="tree" aria-label="Salesforce role hierarchy">
												{roleTree.roots.map((root) => (
													<RoleTreeNode key={root.id} node={root} currentUserId={profile.id} currentRoleId={roleTree.currentUserRoleId ?? ""} />
												))}
											</ul>
										)}
								</>
							)}
				</section>
			)}
		</main>
	);
}
