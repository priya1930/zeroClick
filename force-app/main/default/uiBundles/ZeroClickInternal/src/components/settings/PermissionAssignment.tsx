import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, LoaderCircle, RotateCcw, Search, ShieldCheck } from "lucide-react";
import {
	ACCESS_FIELDS,
	NO_ACCESS,
	getAccessPermissions,
	getAccessSettings,
	getCurrentUserId,
	getTeamMembers,
	resolveAccess,
	saveAccess,
	type AccessKey,
	type AccessSetting,
	type AccessState,
	type TeamMember,
} from "../../api/buttonAccess";
import "./PermissionAssignment.css";

type Status = { variant: "success" | "error"; message: string } | null;

function initials(name: string): string {
	return name.trim().split(/\s+/).map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase();
}

function sameAccess(a: AccessState, b: AccessState): boolean {
	return ACCESS_FIELDS.every(({ key }) => a[key] === b[key]);
}

/**
 * React version of the LWC salesRepPermissionControl: pick direct reports,
 * review their Lead action access and save it to User_Button_Access__c.
 */
export default function PermissionAssignment() {
	const [members, setMembers] = useState<TeamMember[]>([]);
	const [settings, setSettings] = useState<AccessSetting[]>([]);
	const [canWrite, setCanWrite] = useState(false);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState("");
	const [reloadVersion, setReloadVersion] = useState(0);
	const [search, setSearch] = useState("");
	const [roleFilter, setRoleFilter] = useState("");
	const [deptFilter, setDeptFilter] = useState("");
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [access, setAccess] = useState<AccessState>({ ...NO_ACCESS });
	const [saving, setSaving] = useState(false);
	const [status, setStatus] = useState<Status>(null);

	useEffect(() => {
		let active = true;
		async function load() {
			setLoading(true);
			setLoadError("");
			try {
				const managerId = await getCurrentUserId();
				const [team, accessSettings, permissions] = await Promise.all([
					getTeamMembers(managerId),
					getAccessSettings(),
					getAccessPermissions().catch(() => ({ createable: false, updateable: false })),
				]);
				if (!active) return;
				setMembers(team);
				setSettings(accessSettings);
				setCanWrite(permissions.createable && permissions.updateable);
			} catch (cause) {
				if (active) setLoadError(cause instanceof Error ? cause.message : "Unable to load team members.");
			} finally {
				if (active) setLoading(false);
			}
		}
		void load();
		return () => { active = false; };
	}, [reloadVersion]);

	const roles = useMemo(() => [...new Set(members.map(({ role }) => role))].sort(), [members]);
	const departments = useMemo(() => [...new Set(members.map(({ department }) => department))].sort(), [members]);
	const filteredMembers = useMemo(() => {
		const term = search.trim().toLowerCase();
		return members.filter((member) =>
			(!term || member.name.toLowerCase().includes(term))
			&& (!roleFilter || member.role === roleFilter)
			&& (!deptFilter || member.department === deptFilter)
		);
	}, [members, search, roleFilter, deptFilter]);

	const selectedMembers = members.filter(({ id }) => selectedIds.includes(id));
	// As in the LWC: one user shows their current access; several users start
	// from "no access" and the chosen access is applied to all of them.
	const baseline = useMemo<AccessState>(() => {
		const selected = members.filter(({ id }) => selectedIds.includes(id));
		return selected.length === 1 ? resolveAccess(settings, selected[0]) : { ...NO_ACCESS };
	}, [members, selectedIds, settings]);
	const hasChanges = selectedIds.length > 0 && !sameAccess(access, baseline);

	function changeSelection(next: string[]) {
		setSelectedIds(next);
		const selected = members.filter(({ id }) => next.includes(id));
		setAccess(selected.length === 1 ? resolveAccess(settings, selected[0]) : { ...NO_ACCESS });
		setStatus(null);
	}

	function toggleMember(memberId: string, checked: boolean) {
		changeSelection(checked ? [...selectedIds, memberId] : selectedIds.filter((id) => id !== memberId));
	}

	function setAll(value: boolean) {
		setAccess(Object.fromEntries(ACCESS_FIELDS.map(({ key }) => [key, value])) as AccessState);
		setStatus(null);
	}

	function clearFilters() {
		setSearch("");
		setRoleFilter("");
		setDeptFilter("");
	}

	function resetAll() {
		changeSelection([]);
		clearFilters();
	}

	async function handleSave() {
		if (saving || !hasChanges || !canWrite) return;
		const userIds = [...selectedIds];
		setSaving(true);
		setStatus(null);
		try {
			const result = await saveAccess(userIds, access, settings);
			const refreshed = await getAccessSettings().catch(() => null);
			if (refreshed) setSettings(refreshed);

			if (result.failed.length === 0) {
				setStatus({ variant: "success", message: `Permissions updated for ${result.saved.length} member(s).` });
				// Keep the selection; the refreshed settings become the new baseline.
				if (refreshed && userIds.length === 1) {
					const member = members.find(({ id }) => id === userIds[0]);
					if (member) setAccess(resolveAccess(refreshed, member));
				} else if (userIds.length > 1) {
					changeSelection([]);
				}
			} else {
				const names = result.failed
					.map(({ userId, message }) => `${members.find(({ id }) => id === userId)?.name ?? userId}: ${message}`)
					.join("\n");
				setStatus({
					variant: "error",
					message: `${result.saved.length ? `Updated ${result.saved.length} member(s), but ` : ""}${result.failed.length} update(s) failed.\n${names}`,
				});
				setSelectedIds(result.failed.map(({ userId }) => userId));
			}
		} catch (cause) {
			setStatus({ variant: "error", message: cause instanceof Error ? cause.message : "Failed to update permissions." });
		} finally {
			setSaving(false);
		}
	}

	const allFilteredSelected = filteredMembers.length > 0 && filteredMembers.every(({ id }) => selectedIds.includes(id));

	return (
		<section className="workspace-card permission-assignment" aria-labelledby="permission-assignment-title">
			<div className="workspace-section-heading">
				<div>
					<h2 id="permission-assignment-title">Permission Assignment</h2>
					<p className="workspace-muted">Choose which Lead actions your direct reports can use in ZeroClick.</p>
				</div>
				<ShieldCheck size={22} aria-hidden="true" />
			</div>

			{loading && <p className="workspace-state" role="status"><LoaderCircle size={16} className="workspace-spin" aria-hidden="true" /> Loading team members…</p>}

			{!loading && loadError && (
				<div className="workspace-error" role="alert">
					<AlertCircle size={20} aria-hidden="true" />
					<div>
						<strong>Unable to load permission assignments.</strong>
						<p>{loadError}</p>
						<button type="button" className="workspace-button" onClick={() => setReloadVersion((value) => value + 1)}>Try again</button>
					</div>
				</div>
			)}

			{!loading && !loadError && members.length === 0 && (
				<p className="workspace-muted permission-empty">You don't have any active direct reports, so there is no one to assign permissions to.</p>
			)}

			{!loading && !loadError && members.length > 0 && (
				<>
					{!canWrite && (
						<p className="permission-warning" role="status">
							You can view these settings, but your Salesforce permissions don't allow changing them. Ask a Salesforce administrator for access.
						</p>
					)}

					<div className="permission-filters">
						<label className="permission-search">
							<Search size={15} aria-hidden="true" />
							<input type="search" placeholder="Search team members" aria-label="Search team members" value={search} onChange={(event) => setSearch(event.target.value)} />
						</label>
						<select aria-label="Filter by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
							<option value="">All Roles</option>
							{roles.map((role) => <option key={role} value={role}>{role}</option>)}
						</select>
						<select aria-label="Filter by department" value={deptFilter} onChange={(event) => setDeptFilter(event.target.value)}>
							<option value="">All Departments</option>
							{departments.map((department) => <option key={department} value={department}>{department}</option>)}
						</select>
						<button type="button" className="permission-link-button" onClick={clearFilters} disabled={!search && !roleFilter && !deptFilter}>Clear filters</button>
					</div>

					<div className="permission-panels">
						<div className="permission-panel">
							<div className="permission-panel-heading">
								<h3>Team Members <span>{selectedIds.length} of {members.length} selected</span></h3>
								<button
									type="button"
									className="permission-link-button"
									disabled={saving || filteredMembers.length === 0}
									onClick={() => changeSelection(allFilteredSelected
										? selectedIds.filter((id) => !filteredMembers.some((member) => member.id === id))
										: [...new Set([...selectedIds, ...filteredMembers.map(({ id }) => id)])])}
								>
									{allFilteredSelected ? "Deselect all" : "Select all"}
								</button>
							</div>
							<ul className="permission-member-list">
								{filteredMembers.map((member) => (
									<li key={member.id}>
										<label className={selectedIds.includes(member.id) ? "is-selected" : undefined}>
											<input
												type="checkbox"
												checked={selectedIds.includes(member.id)}
												disabled={saving}
												onChange={(event) => toggleMember(member.id, event.target.checked)}
											/>
											<span className="permission-avatar" aria-hidden="true">{initials(member.name)}</span>
											<span className="permission-member-text">
												<strong>{member.name}</strong>
												<span>{member.role} · {member.department}</span>
											</span>
										</label>
									</li>
								))}
								{filteredMembers.length === 0 && <li className="workspace-muted">No team members match these filters.</li>}
							</ul>
						</div>

						<fieldset className="permission-panel" disabled={saving || selectedIds.length === 0}>
							<legend className="permission-panel-heading">
								<h3>Lead Actions</h3>
							</legend>
							<p className="workspace-muted permission-help">
								{selectedIds.length === 0
									? "Select one or more team members."
									: selectedIds.length === 1
										? `Current access for ${selectedMembers[0]?.name}.`
										: `These settings will be applied to all ${selectedIds.length} selected members.`}
							</p>
							{ACCESS_FIELDS.map(({ key, label }) => (
								<label key={key} className="permission-toggle">
									<input
										type="checkbox"
										checked={access[key as AccessKey]}
										onChange={(event) => {
											setAccess((current) => ({ ...current, [key]: event.target.checked }));
											setStatus(null);
										}}
									/>
									{label}
								</label>
							))}
							<div className="permission-quick-actions">
								<button type="button" className="permission-link-button" onClick={() => setAll(true)}>Grant all</button>
								<button type="button" className="permission-link-button" onClick={() => setAll(false)}>Revoke all</button>
							</div>
						</fieldset>
					</div>

					{status && (
						status.variant === "success"
							? <p className="workspace-success" role="status"><Check size={16} aria-hidden="true" />{status.message}</p>
							: <div className="workspace-error" role="alert"><AlertCircle size={18} aria-hidden="true" /><p>{status.message}</p></div>
					)}

					<div className="workspace-form-actions">
						<button type="button" className="workspace-button" onClick={resetAll} disabled={saving || (selectedIds.length === 0 && !search && !roleFilter && !deptFilter)}>
							<RotateCcw size={14} aria-hidden="true" />Reset
						</button>
						<button type="button" className="workspace-button workspace-button-primary" onClick={() => void handleSave()} disabled={saving || !hasChanges || !canWrite}>
							{saving && <LoaderCircle size={15} className="workspace-spin" aria-hidden="true" />}
							{saving ? "Saving…" : "Save Permissions"}
						</button>
					</div>
					<p className="workspace-footnote">
						Saved to the ZeroClick button-access setting that controls the Create, Edit and Delete actions in the Leads table. The Salesforce page also assigns the Create/Edit/Delete Access permission sets; this app can't change permission set assignments, so update those in Salesforce if your team relies on them.
					</p>
				</>
			)}
		</section>
	);
}
