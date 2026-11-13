import { useEffect, useState, type ReactNode } from "react";
import {
	BadgeCheck,
	Briefcase,
	Camera,
	Check,
	CircleDollarSign,
	Clock,
	Copy,
	Handshake,
	IdCard,
	Linkedin,
	LogOut,
	Mail,
	MapPin,
	Network,
	Phone,
	Plus,
	Smartphone,
	Sparkles,
	UserRound,
	UserRoundPen,
	Users,
	UsersRound,
	type LucideIcon,
} from "lucide-react";
import { profileRequest, uiApiRequest } from "../api/salesforce";
import { PROFILE_UPDATED_EVENT, profileOverride } from "../api/userDirectory";
import { currentUserPhoto, loadCurrentUser } from "../api/userProfile";
import EditProfileDialog from "../components/EditProfileDialog";
import RoleOrgChart, { type RoleNode } from "../components/RoleOrgChart";
import Loader from "../components/Loader";
import UserAvatar from "../components/UserAvatar";
import { useUserDirectory } from "../hooks/useUserDirectory";
import "./WorkspacePages.css";
import "./ProfilePage.css";

type RecordField<T> = { value?: T | null; displayValue?: string | null } | undefined;
type UserRecord = { fields: Record<string, RecordField<unknown>> };
type AgentStats = {
	leads?: number | null;
	deals?: number | null;
	revenue?: number | null;
	linkedIn?: string | null;
	startWorkingHours?: string | null;
	endingWorkingHours?: string | number | null;
};
type Person = { id: string; name: string; role?: string | null };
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
	phone: string;
	mobile: string;
	aboutMe: string;
	photoUrl: string;
	manager: Person | null;
};
type Tab = "overview" | "team" | "organisation";

// Same User fields the salesAgentProfile LWC reads, plus the ones the Edit Profile dialog can
// change; optionalFields skips any this user can't see.
const USER_FIELDS = [
	"Name", "Title", "Department", "Email", "ManagerId", "Manager.Name", "Manager.Title",
	"LinkedIn__c", "Designation__c", "UserId__c", "Country", "Phone", "MobilePhone", "AboutMe",
].map((field) => `User.${field}`).join(",");

const INITIALS_COLORS = ["#6B7280", "#FFC0CB", "#90EE90", "#87CEEB", "#FFB6C1", "#DDA0DD", "#F0E68C", "#B0C4DE", "#FFE4B5", "#E0BBE4"];

function text(field: RecordField<unknown>): string {
	return field?.value === null || field?.value === undefined ? "" : String(field.value);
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
	return [startText, endText].filter(Boolean).join(" – ");
}

// Minutes after midnight for the work-hour fields, read the same way workHours() shows them.
function workMinutes(start?: string | null, end?: string | number | null): [number, number] | null {
	if (!start || end === null || end === undefined || end === "") return null;
	const from = Number(start.substring(11, 13)) * 60 + Number(start.substring(14, 16));
	const to = typeof end === "number"
		? Math.floor(end / 60000)
		: Number(end.substring(0, 2)) * 60 + Number(end.substring(3, 5));
	return Number.isFinite(from) && Number.isFinite(to) ? [from, to] : null;
}

/** "available" inside the user's Salesforce work hours, "away" outside them, null when not set. */
function availability(start?: string | null, end?: string | number | null): "available" | "away" | null {
	const range = workMinutes(start, end);
	if (!range) return null;
	const now = new Date();
	const minutes = now.getHours() * 60 + now.getMinutes();
	const [from, to] = range;
	const inside = from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
	return inside ? "available" : "away";
}

// Values the user has just saved win over a re-read that Salesforce hasn't caught up with yet.
function withSaved(profile: Profile): Profile {
	const saved = profileOverride(profile.id);
	if (!saved) return profile;
	const fields = (saved.fields ?? {}) as Record<string, string | undefined>;
	return {
		...profile,
		name: saved.name || profile.name,
		jobTitle: fields.Title ?? profile.jobTitle,
		department: fields.Department ?? profile.department,
		designation: fields.Designation__c ?? profile.designation,
		phone: fields.Phone ?? profile.phone,
		mobile: fields.MobilePhone ?? profile.mobile,
		aboutMe: fields.AboutMe ?? profile.aboutMe,
		photoUrl: saved.photoUrl === undefined ? profile.photoUrl : saved.photoUrl ?? "",
	};
}

const countFormat = new Intl.NumberFormat();
const revenueFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const revenueCompact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });

function formatRevenue(value?: number | null): string {
	const amount = value ?? 0;
	return Math.abs(amount) >= 100000 ? revenueCompact.format(amount) : revenueFormat.format(amount);
}

// Salesforce profile photo when the person has one, otherwise coloured initials.
function PersonAvatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
	const color = INITIALS_COLORS[name.charCodeAt(0) % INITIALS_COLORS.length] ?? INITIALS_COLORS[0];
	return <UserAvatar name={name} photoUrl={photoUrl} className="pf-person-avatar" style={{ background: color }} />;
}

/** One labelled value; an empty editable value shows "Not set" with an Add button. */
function DetailRow({ icon: Icon, label, value, href, onAdd, action }: {
	icon: LucideIcon;
	label: string;
	value: string;
	href?: string;
	onAdd?: () => void;
	action?: ReactNode;
}) {
	return (
		<div className={`pf-detail${value ? "" : " is-empty"}`}>
			<span className="pf-detail-icon" aria-hidden="true"><Icon size={17} /></span>
			<div className="pf-detail-text">
				<span className="pf-detail-label">{label}</span>
				{value
					? href
						? <a className="pf-detail-value" href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{value}</a>
						: <span className="pf-detail-value">{value}</span>
					: <span className="pf-detail-value is-muted">Not set</span>}
			</div>
			{value ? action : onAdd && (
				<button type="button" className="pf-add" onClick={onAdd} aria-label={`Add ${label.toLowerCase()}`}>
					<Plus size={13} aria-hidden="true" />Add
				</button>
			)}
		</div>
	);
}

function CopyButton({ value, label }: { value: string; label: string }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return undefined;
		const timer = window.setTimeout(() => setCopied(false), 1600);
		return () => window.clearTimeout(timer);
	}, [copied]);
	return (
		<button
			type="button"
			className={`pf-icon-button${copied ? " is-done" : ""}`}
			title={copied ? "Copied" : `Copy ${label}`}
			aria-label={copied ? `${label} copied` : `Copy ${label}`}
			onClick={() => {
				void navigator.clipboard?.writeText(value).then(() => setCopied(true)).catch(() => undefined);
			}}
		>
			{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
		</button>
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
	const [tab, setTab] = useState<Tab>("overview");
	// null = closed; "" = open; a field API name = open with that field focused.
	const [editing, setEditing] = useState<string | null>(null);
	// Bumped when the profile is edited (here or elsewhere) to re-read it.
	const [reloadKey, setReloadKey] = useState(0);
	const { byId: directory } = useUserDirectory();
	const photos = new Map([...directory.values()].map((user) => [user.id, user.photoUrl]));

	useEffect(() => {
		// Show the saved values at once, then re-read everything from Salesforce.
		function reload() {
			setProfile((current) => (current ? withSaved(current) : current));
			setReloadKey((key) => key + 1);
		}
		window.addEventListener(PROFILE_UPDATED_EVENT, reload);
		return () => window.removeEventListener(PROFILE_UPDATED_EVENT, reload);
	}, []);

	useEffect(() => {
		let active = true;

		async function load() {
			try {
				const me = await loadCurrentUser();
				const [record, agentStats] = await Promise.all([
					uiApiRequest<UserRecord>(`ui-api/records/${encodeURIComponent(me.id)}?optionalFields=${USER_FIELDS}`, "GET"),
					profileRequest<AgentStats>("stats").catch(() => null),
				]);
				const fields = record.fields;
				const managerFields = (fields.Manager?.value as UserRecord | null | undefined)?.fields;
				const managerId = text(fields.ManagerId);
				const manager = managerId ? { id: managerId, name: text(managerFields?.Name), role: text(managerFields?.Title) } : null;
				if (!active) return;
				setProfile(withSaved({
					id: me.id,
					name: text(fields.Name),
					email: text(fields.Email),
					jobTitle: text(fields.Title),
					department: text(fields.Department),
					designation: text(fields.Designation__c),
					employeeId: text(fields.UserId__c),
					workLocation: text(fields.Country),
					phone: text(fields.Phone),
					mobile: text(fields.MobilePhone),
					aboutMe: text(fields.AboutMe),
					photoUrl: currentUserPhoto(me, "large"),
					manager,
				}));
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
	}, [reloadKey]);

	useEffect(() => {
		if (tab !== "organisation" || roleTree || orgError) return;
		let active = true;
		profileRequest<RoleTree>("role-tree")
			.then((tree) => { if (active) setRoleTree(tree); })
			.catch((cause) => { if (active) setOrgError(cause instanceof Error ? cause.message : "Unable to load the role hierarchy."); });
		return () => { active = false; };
	}, [tab, roleTree, orgError]);

	if (loading) {
		return <main className="workspace-page"><Loader size="lg" label="Loading profile…" /></main>;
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
	const status = availability(stats?.startWorkingHours, stats?.endingWorkingHours);
	const savedLinkedIn = profileOverride(profile.id)?.fields?.LinkedIn__c;
	const linkedInValue = savedLinkedIn !== undefined ? savedLinkedIn : stats?.linkedIn;
	const linkedIn = linkedInValue ? (linkedInValue.startsWith("http") ? linkedInValue : `https://${linkedInValue}`) : "";
	const logoutUrl = `${globalThis.SFDC_ENV?.orgUrl ?? ""}/secur/logout.jsp`;
	const openEdit = (field = "") => setEditing(field);

	// Profile completeness: the details people most often look for, all editable in the dialog.
	const checklist = [
		{ done: Boolean(profile.photoUrl), label: "photo", field: "" },
		{ done: Boolean(profile.jobTitle), label: "job title", field: "Title" },
		{ done: Boolean(profile.department), label: "department", field: "Department" },
		{ done: Boolean(profile.designation), label: "designation", field: "Designation__c" },
		{ done: Boolean(profile.phone || profile.mobile), label: "phone", field: "Phone" },
		{ done: Boolean(linkedIn), label: "LinkedIn", field: "LinkedIn__c" },
		{ done: Boolean(profile.aboutMe), label: "about me", field: "AboutMe" },
	];
	const completed = checklist.filter(({ done }) => done).length;
	const completeness = Math.round((completed / checklist.length) * 100);
	const missing = checklist.filter(({ done }) => !done);
	const subtitle = [profile.jobTitle, profile.department].filter(Boolean).join(" · ");

	const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
		{ id: "overview", label: "Overview", icon: UserRound },
		// { id: "team", label: "Team", icon: UsersRound },
		{ id: "organisation", label: "Organisation", icon: Network },
	];

	return (
		<main className="workspace-page agent-profile pf-page">
			<header className="pf-heading">
				<div>
					<h1>Profile</h1>
					<p>Your Salesforce profile, numbers and team in one place.</p>
				</div>
				{/* Ends the Salesforce session. */}
				<a className="agent-logout" href={logoutUrl}>
					<LogOut size={16} aria-hidden="true" />
					Log out
				</a>
			</header>

			<div className="pf-layout">
				{/* ---------- Identity card ---------- */}
				<aside className="pf-card pf-identity" aria-label="Your profile">
					<div className="pf-cover" aria-hidden="true" />
					<div className="pf-avatar-wrap">
						<UserAvatar name={profile.name} photoUrl={profile.photoUrl} className="pf-avatar" fallback="icon" />
						<button type="button" className="pf-avatar-edit" onClick={() => openEdit()} aria-label="Change profile photo" title="Change photo">
							<Camera size={15} aria-hidden="true" />
						</button>
					</div>
					<h2 className="pf-name">{profile.name}</h2>
					{subtitle
						? <p className="pf-subtitle">{subtitle}</p>
						: <button type="button" className="pf-link" onClick={() => openEdit("Title")}><Plus size={13} aria-hidden="true" />Add your job title</button>}

					<div className="pf-badges">
						{status && (
							<span className={`pf-status${status === "away" ? " is-away" : ""}`}>
								<span className="pf-status-dot" aria-hidden="true" />
								{status === "available" ? "Available now" : "Outside work hours"}
							</span>
						)}
						{hours && <span className="pf-chip"><Clock size={13} aria-hidden="true" />{hours}</span>}
						{profile.workLocation && <span className="pf-chip"><MapPin size={13} aria-hidden="true" />{profile.workLocation}</span>}
					</div>

					<div className="pf-actions">
						<button type="button" className="pf-button is-primary" onClick={() => openEdit()}>
							<UserRoundPen size={16} aria-hidden="true" />Edit profile
						</button>
						<a
							className={`pf-button is-icon${profile.email ? "" : " is-disabled"}`}
							href={profile.email ? `mailto:${profile.email}` : undefined}
							title={profile.email ? `Email ${profile.email}` : "No email address"}
							aria-label="Send email"
						>
							<Mail size={17} aria-hidden="true" />
						</a>
						{linkedIn ? (
							<a className="pf-button is-icon" href={linkedIn} target="_blank" rel="noopener noreferrer" title="Open LinkedIn profile" aria-label="Open LinkedIn profile">
								<Linkedin size={17} aria-hidden="true" />
							</a>
						) : (
							<button type="button" className="pf-button is-icon is-muted" title="Add your LinkedIn profile" aria-label="Add your LinkedIn profile" onClick={() => openEdit("LinkedIn__c")}>
								<Linkedin size={17} aria-hidden="true" />
							</button>
						)}
					</div>

					<section className="pf-complete" aria-label="Profile completeness">
						<div className="pf-complete-head">
							<span><Sparkles size={14} aria-hidden="true" />Profile strength</span>
							<strong>{completeness}%</strong>
						</div>
						<div className="pf-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completeness} aria-label="Profile completeness">
							<span style={{ width: `${completeness}%` }} />
						</div>
						{missing.length > 0 ? (
							<>
								<p>Add these so teammates know who you are:</p>
								<div className="pf-missing">
									{missing.map(({ label, field }) => (
										<button key={label} type="button" className="pf-missing-chip" onClick={() => openEdit(field)}>
											<Plus size={12} aria-hidden="true" />{label}
										</button>
									))}
								</div>
							</>
						) : (
							<p className="pf-complete-done"><Check size={14} aria-hidden="true" />Your profile is complete.</p>
						)}
					</section>
				</aside>

				{/* ---------- Numbers and details ---------- */}
				<div className="pf-main">
					<section className="pf-stats" aria-label="Your numbers">
						<div className="pf-card pf-stat is-leads">
							<span className="pf-stat-icon" aria-hidden="true"><Users size={20} /></span>
							<div><strong>{countFormat.format(stats?.leads ?? 0)}</strong><span>Leads owned</span></div>
						</div>
						<div className="pf-card pf-stat is-deals">
							<span className="pf-stat-icon" aria-hidden="true"><Handshake size={20} /></span>
							<div><strong>{countFormat.format(stats?.deals ?? 0)}</strong><span>Deals</span></div>
						</div>
						<div className="pf-card pf-stat is-revenue">
							<span className="pf-stat-icon" aria-hidden="true"><CircleDollarSign size={20} /></span>
							<div><strong title={revenueFormat.format(stats?.revenue ?? 0)}>{formatRevenue(stats?.revenue)}</strong><span>Revenue</span></div>
						</div>
					</section>

					<div className="pf-tabs" role="tablist" aria-label="Profile sections">
						{TABS.map(({ id, label, icon: Icon }) => (
							<button
								key={id}
								id={`pf-tab-${id}`}
								type="button"
								role="tab"
								aria-selected={tab === id}
								aria-controls={`pf-panel-${id}`}
								className={tab === id ? "is-active" : ""}
								onClick={() => setTab(id)}
								onKeyDown={(event) => {
									if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
									event.preventDefault();
									const index = TABS.findIndex((item) => item.id === tab);
									const next = TABS[(index + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
									setTab(next.id);
									document.getElementById(`pf-tab-${next.id}`)?.focus();
								}}
								tabIndex={tab === id ? 0 : -1}
							>
								<Icon size={15} aria-hidden="true" />{label}
							</button>
						))}
					</div>

					{tab === "overview" && (
						<div id="pf-panel-overview" role="tabpanel" aria-labelledby="pf-tab-overview" className="pf-panel">
							<section className="pf-card pf-section">
								<header className="pf-section-head">
									<h3>About</h3>
									<button type="button" className="pf-link" onClick={() => openEdit("AboutMe")}>
										<UserRoundPen size={13} aria-hidden="true" />{profile.aboutMe ? "Edit" : "Add"}
									</button>
								</header>
								{profile.aboutMe
									? <p className="pf-about">{profile.aboutMe}</p>
									: <p className="pf-about is-empty">Tell your team a little about yourself: what you work on and how you like to be contacted.</p>}
							</section>

							<div className="pf-two-col">
								<section className="pf-card pf-section">
									<header className="pf-section-head"><h3>Work details</h3></header>
									<div className="pf-details">
										<DetailRow icon={IdCard} label="Employee ID" value={profile.employeeId} />
										<DetailRow icon={BadgeCheck} label="Designation" value={profile.designation} onAdd={() => openEdit("Designation__c")} />
										<DetailRow icon={Briefcase} label="Job title" value={profile.jobTitle} onAdd={() => openEdit("Title")} />
										<DetailRow icon={Users} label="Department" value={profile.department} onAdd={() => openEdit("Department")} />
									</div>
								</section>

								<section className="pf-card pf-section">
									<header className="pf-section-head"><h3>Contact</h3></header>
									<div className="pf-details">
										<DetailRow
											icon={Mail}
											label="Email"
											value={profile.email}
											href={profile.email ? `mailto:${profile.email}` : undefined}
											action={profile.email ? <CopyButton value={profile.email} label="email" /> : undefined}
										/>
										<DetailRow icon={Phone} label="Phone" value={profile.phone} href={profile.phone ? `tel:${profile.phone}` : undefined} onAdd={() => openEdit("Phone")} />
										<DetailRow icon={Smartphone} label="Mobile" value={profile.mobile} href={profile.mobile ? `tel:${profile.mobile}` : undefined} onAdd={() => openEdit("MobilePhone")} />
										<DetailRow icon={MapPin} label="Work location" value={profile.workLocation} />
									</div>
								</section>
							</div>
						</div>
					)}

					{tab === "team" && (
						<div id="pf-panel-team" role="tabpanel" aria-labelledby="pf-tab-team" className="pf-panel">
							<section className="pf-card pf-section">
								{profile.manager ? (
									<>
										<header className="pf-section-head"><h3>Your manager</h3></header>
										<div className="pf-person is-manager">
											<PersonAvatar name={profile.manager.name} photoUrl={photos.get(profile.manager.id)} />
											<div><strong>{profile.manager.name}</strong><span>{profile.manager.role || "Manager"}</span></div>
										</div>
										<header className="pf-section-head"><h3>You work with <span className="pf-count">{team.length}</span></h3></header>
										{team.length > 0 ? (
											<div className="pf-team-grid">
												{team.map((member) => (
													<div key={member.id} className="pf-person">
														<PersonAvatar name={member.name} photoUrl={photos.get(member.id)} />
														<div><strong>{member.name}</strong><span>{member.role || "Team member"}</span></div>
													</div>
												))}
											</div>
										) : <p className="pf-empty">No one else reports to your manager yet.</p>}
									</>
								) : (
									<div className="pf-empty-state">
										<span aria-hidden="true"><UsersRound size={26} /></span>
										<strong>No manager set in Salesforce</strong>
										<p>Once your Salesforce admin sets your manager, your manager and teammates appear here.</p>
										<button type="button" className="pf-button" onClick={() => setTab("organisation")}>
											<Network size={15} aria-hidden="true" />See the organisation
										</button>
									</div>
								)}
							</section>
						</div>
					)}

					{tab === "organisation" && (
						<div id="pf-panel-organisation" role="tabpanel" aria-labelledby="pf-tab-organisation" className="pf-panel">
							<section className="pf-card pf-section">
								<header className="pf-section-head"><h3>Role hierarchy</h3></header>
								{orgError ? <p className="pf-empty" role="alert">{orgError}</p>
									: !roleTree ? <Loader label="Loading role hierarchy…" />
										: (
											<>
												{!roleTree.currentUserRoleId && <p className="pf-empty">You don't have a Salesforce role assigned yet.</p>}
												{roleTree.roots.length === 0
													? <p className="pf-empty">No roles are set up in Salesforce.</p>
													: (
														<RoleOrgChart
															roots={roleTree.roots}
															currentUserId={profile.id}
															currentRoleId={roleTree.currentUserRoleId ?? ""}
															photos={photos}
														/>
													)}
											</>
										)}
							</section>
						</div>
					)}
				</div>
			</div>

			{editing !== null && (
				<EditProfileDialog
					userId={profile.id}
					name={profile.name}
					photoUrl={profile.photoUrl}
					focusField={editing || undefined}
					onClose={() => setEditing(null)}
				/>
			)}
		</main>
	);
}
