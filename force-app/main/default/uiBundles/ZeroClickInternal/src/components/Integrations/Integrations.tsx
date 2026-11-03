import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowLeftRight, Check, LoaderCircle, Lock, Pencil, Plug, Trash2, X } from "lucide-react";
import { integrationRequest } from "../../api/salesforce";
import { Toaster, toast } from "../ui/sonner";
import hubspotLogo from "../../assets/images/integrations/hubspot.svg";
import mondayLogo from "../../assets/images/integrations/monday.png";
import zohoLogo from "../../assets/images/integrations/zoho.svg";
import "./Integrations.css";

// Official wordmarks (hubspot.com/brands, monday.com press kit, zoho.com), bundled so no third-party host is needed.
const OFFICIAL_LOGOS: Record<string, string> = {
	hubspot: hubspotLogo,
	monday: mondayLogo,
	zoho: zohoLogo,
};

type Integration = { id: string; name: string; logo: string; connected: boolean };
type MappingWrapper = { sfField?: string | null; crmField?: string | null };
type MappingRow = {
	key: string;
	sfField: string;
	crmField: string;
	saved: boolean;
	originalSfField?: string;
	originalCrmField?: string;
};
type Prediction = { status?: string; message?: string };
type CrmConfig = { label: string; short: string; color: string; isBeta: boolean; description: string };

const CRM_CONFIGS: Record<string, CrmConfig> = {
	HubSpot: { label: "HubSpot", short: "H", color: "#ff7a59", isBeta: true, description: "Marketing, sales, and service software." },
	Zoho: { label: "Zoho CRM", short: "Z", color: "#e42527", isBeta: false, description: "CRM for sales, marketing, and support." },
	Monday: { label: "Monday CRM", short: "M", color: "#6c6cff", isBeta: false, description: "Visual CRM for pipelines and deals." },
};
const SYNC_OBJECTS = ["Lead", "Contact", "Opportunity", "Account", "Task"];
const DEFAULT_SYNC_OBJECTS = ["Lead", "Contact"];
// Copied from the LWC: predictSync always receives this earlier HubSpot error, so it always warns about the record limit.
const LAST_SYNC_RESPONSE = '{"status":"error","message":"Portal 244721221 cannot create another CONTACT. It has exceeded the limit of 1000 ","correlationId":"019d3f50-5d28-7018-a16c-db3470d5f4e5","category":"PAYMENT_REQUIRED"}';

const SF_TYPES: Record<string, string> = {
	string: "text", textarea: "text", phone: "text", email: "text", url: "text", picklist: "text", reference: "text",
	boolean: "boolean", double: "number", currency: "number", percent: "number", int: "number", date: "date", datetime: "date",
};
const CRM_TYPES: Record<string, string> = {
	text: "text", string: "text", email: "text", phone: "text", status: "text", dropdown: "text", people: "text", name: "text",
	number: "number", numeric: "number", currency: "number", boolean: "boolean", checkbox: "boolean", date: "date", datetime: "date",
};

function normalizeType(type: string | undefined, source: "sf" | "crm"): string {
	if (!type) return "";
	const value = type.toLowerCase();
	return (source === "sf" ? SF_TYPES : CRM_TYPES)[value] ?? value;
}

function crmConfig(provider: string): CrmConfig {
	const key = Object.keys(CRM_CONFIGS).find((name) => name.toLowerCase() === provider.toLowerCase());
	return key ? CRM_CONFIGS[key] : { label: provider, short: provider.charAt(0).toUpperCase(), color: "#5b6b80", isBeta: false, description: "" };
}

function errorMessage(cause: unknown, fallback: string): string {
	return cause instanceof Error ? cause.message : fallback;
}

let rowCounter = 0;
function newRowKey(): string {
	rowCounter += 1;
	return `mapping-${rowCounter}`;
}

function AppBadge({ provider, small = false }: { provider: string; small?: boolean }) {
	const config = crmConfig(provider);
	return (
		<span className={`integration-badge${small ? " is-small" : ""}`} style={{ background: config.color }} aria-hidden="true">
			{config.short}
		</span>
	);
}

function AppLogo({ provider, fallbackUrl }: { provider: string; fallbackUrl?: string }) {
	const [failed, setFailed] = useState(false);
	const official = OFFICIAL_LOGOS[provider.toLowerCase()];
	const src = official ?? fallbackUrl;
	if (failed || !src) return <AppBadge provider={provider} />;
	return <img src={src} alt={`${crmConfig(provider).label} logo`} onError={() => setFailed(true)} />;
}

function CrmConfiguration({
	provider,
	onBack,
	onDisconnect,
}: {
	provider: string;
	onBack: () => void;
	onDisconnect: () => void;
}) {
	const crm = crmConfig(provider);
	const [activeTab, setActiveTab] = useState<"settings" | "mapping">("settings");
	const [syncObjects, setSyncObjects] = useState<string[]>(DEFAULT_SYNC_OBJECTS);
	const [crmObjects, setCrmObjects] = useState<string[]>([]);
	const [sfObject, setSfObject] = useState("");
	const [crmObject, setCrmObject] = useState("");
	const [sfFieldTypes, setSfFieldTypes] = useState<Record<string, string>>({});
	const [crmFieldTypes, setCrmFieldTypes] = useState<Record<string, string>>({});
	const [mappings, setMappings] = useState<MappingRow[]>([]);
	const [loadingMappings, setLoadingMappings] = useState(false);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		let active = true;
		integrationRequest<string[]>(`objects?provider=${encodeURIComponent(provider)}`, "GET")
			.then((objects) => { if (active) setCrmObjects(objects ?? []); })
			.catch(() => { if (active) setCrmObjects([]); });
		return () => { active = false; };
	}, [provider]);

	useEffect(() => {
		if (!sfObject) return;
		let active = true;
		integrationRequest<Record<string, string>>(`sf-fields?object=${encodeURIComponent(sfObject)}`, "GET")
			.then((fields) => { if (active) setSfFieldTypes(fields ?? {}); })
			.catch((cause) => { if (active) toast.error("Error", { description: errorMessage(cause, "Unable to load Salesforce fields.") }); });
		return () => { active = false; };
	}, [sfObject]);

	useEffect(() => {
		if (!crmObject) return;
		let active = true;
		integrationRequest<Record<string, string>>(
			`crm-fields?provider=${encodeURIComponent(provider)}&object=${encodeURIComponent(crmObject)}`,
			"GET"
		)
			.then((fields) => { if (active) setCrmFieldTypes(fields ?? {}); })
			.catch((cause) => { if (active) toast.error("Error", { description: errorMessage(cause, `Unable to load ${crm.label} fields.`) }); });
		return () => { active = false; };
	}, [provider, crmObject, crm.label]);

	useEffect(() => {
		if (!sfObject || !crmObject) return;
		let active = true;
		setLoadingMappings(true);
		const query = `provider=${encodeURIComponent(provider)}&sfObject=${encodeURIComponent(sfObject)}&crmObject=${encodeURIComponent(crmObject)}`;
		integrationRequest<MappingWrapper[]>(`mappings?${query}`, "GET")
			.then((rows) => {
				if (!active) return;
				setMappings((rows ?? []).map((row) => ({
					key: newRowKey(),
					sfField: row.sfField ?? "",
					crmField: row.crmField ?? "",
					saved: true,
				})));
			})
			.catch(() => { if (active) setMappings([]); })
			.finally(() => { if (active) setLoadingMappings(false); });
		return () => { active = false; };
	}, [provider, sfObject, crmObject]);

	const sfFields = Object.keys(sfFieldTypes);
	const crmFields = Object.keys(crmFieldTypes);

	function mappingError(row: MappingRow): string {
		const sfType = sfFieldTypes[row.sfField];
		const crmType = crmFieldTypes[row.crmField];
		if (!row.sfField || !row.crmField || !sfType || !crmType) return "";
		return normalizeType(sfType, "sf") === normalizeType(crmType, "crm") ? "" : `Cannot map ${sfType} → ${crmType}.`;
	}

	const hasErrors = mappings.some((row) => mappingError(row));
	const rowsToSave = mappings.filter((row) => !row.saved && row.sfField && row.crmField);

	// Each field can be mapped once: hide fields other rows already use.
	function fieldOptions(fields: string[], current: string, side: "sfField" | "crmField"): string[] {
		const used = new Set(mappings.map((row) => row[side]).filter((value) => value && value !== current));
		return [...new Set([...(current ? [current] : []), ...fields])].filter((field) => !used.has(field));
	}

	function changeSfObject(value: string) {
		if (value === sfObject) return;
		setMappings([]);
		setSfFieldTypes({});
		setSfObject(value);
	}

	function changeCrmObject(value: string) {
		if (value === crmObject) return;
		setMappings([]);
		setCrmFieldTypes({});
		setCrmObject(value);
	}

	function updateRow(key: string, changes: Partial<MappingRow>) {
		setMappings((rows) => rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));
	}

	function addMapping() {
		setMappings((rows) => [...rows, { key: newRowKey(), sfField: "", crmField: "", saved: false }]);
	}

	function editMapping(row: MappingRow) {
		updateRow(row.key, { saved: false, originalSfField: row.sfField, originalCrmField: row.crmField });
	}

	// ✕ on a new row removes it; on a row being edited it cancels the edit.
	function cancelRow(row: MappingRow) {
		if (row.originalSfField !== undefined) {
			updateRow(row.key, {
				saved: true,
				sfField: row.originalSfField,
				crmField: row.originalCrmField ?? "",
				originalSfField: undefined,
				originalCrmField: undefined,
			});
		} else {
			setMappings((rows) => rows.filter((item) => item.key !== row.key));
		}
	}

	async function deleteMapping(row: MappingRow) {
		try {
			await integrationRequest("mappings/delete", "POST", {
				provider,
				sfObject,
				crmObject,
				sfField: row.originalSfField ?? row.sfField,
				crmField: row.originalCrmField ?? row.crmField,
			});
			setMappings((rows) => rows.filter((item) => item.key !== row.key));
			toast.success("Deleted", { description: "Mapping removed successfully" });
		} catch {
			toast.error("Error", { description: "Failed to delete mapping" });
		}
	}

	async function saveMappings() {
		if (hasErrors || !rowsToSave.length) return;
		setSaving(true);
		const cleanMappings = rowsToSave.map(({ sfField, crmField }) => ({ sfField, crmField }));
		try {
			// Edited rows replace their old mapping.
			await Promise.all(rowsToSave
				.filter((row) => row.originalSfField && row.originalCrmField)
				.map((row) => integrationRequest("mappings/delete", "POST", {
					provider,
					sfObject,
					crmObject,
					sfField: row.originalSfField,
					crmField: row.originalCrmField,
				})));
			const prediction = await integrationRequest<Prediction>("predict", "POST", {
				sfObject,
				crmObject,
				mappings: cleanMappings,
				lastSyncResponse: JSON.stringify(LAST_SYNC_RESPONSE),
			});
			if (prediction.status === "warning") toast.warning("Warning", { description: prediction.message });
			else toast.success("Info", { description: prediction.message });
			await integrationRequest("mappings", "POST", { provider, sfObject, crmObject, mappings: cleanMappings });
			const savedKeys = new Set(rowsToSave.map((row) => row.key));
			setMappings((rows) => rows.map((row) => savedKeys.has(row.key)
				? { ...row, saved: true, originalSfField: undefined, originalCrmField: undefined }
				: row));
			toast.success("Success", { description: "Mappings saved successfully" });
		} catch {
			toast.error("Error", { description: "Failed during prediction or save" });
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="crm-config">
			<div className="crm-config-top">
				<button type="button" className="integration-back" onClick={onBack}>
					<ArrowLeft size={16} aria-hidden="true" />{crm.label}
				</button>
				<button type="button" className="workspace-button integration-disconnect" onClick={onDisconnect}>
					Disconnect App
				</button>
			</div>

			<div className="crm-config-tabs" role="tablist">
				{crm.isBeta && <span className="integration-beta">Beta</span>}
				<button type="button" role="tab" aria-selected={activeTab === "settings"}
					className={activeTab === "settings" ? "is-active" : ""} onClick={() => setActiveTab("settings")}>
					Settings
				</button>
				<button type="button" role="tab" aria-selected={activeTab === "mapping"}
					className={activeTab === "mapping" ? "is-active" : ""} onClick={() => setActiveTab("mapping")}>
					Field Mapping
				</button>
			</div>

			<div className="crm-config-layout">
				<aside className="workspace-card crm-config-about">
					<div className="integration-logo"><AppLogo provider={provider} /></div>
					<h3>About {crm.label} configuration</h3>
					<p className="workspace-muted">{crm.description}</p>
				</aside>

				<section className="workspace-card crm-config-content">
					{activeTab === "settings" ? (
						<>
							<h2>Salesforce Object Sync</h2>
							<p className="workspace-muted">Choose which Salesforce objects to sync with {crm.label}</p>
							<div className="crm-bulk-actions">
								<button type="button" className="workspace-link-button" onClick={() => setSyncObjects(SYNC_OBJECTS)}>Select All</button>
								<span aria-hidden="true">|</span>
								<button type="button" className="workspace-link-button" onClick={() => setSyncObjects([])}>Clear All</button>
							</div>
							<div className="crm-sync-grid">
								{SYNC_OBJECTS.map((name) => (
									<label key={name} className="crm-sync-tile">
										<span>
											<input type="checkbox" checked={syncObjects.includes(name)}
												onChange={(event) => setSyncObjects((current) => event.target.checked
													? SYNC_OBJECTS.filter((item) => item === name || current.includes(item))
													: current.filter((item) => item !== name))} />
											<strong>{name}</strong>
										</span>
										<small>Sync {name} records</small>
									</label>
								))}
							</div>
						</>
					) : (
						<>
							<h2>Customize Mapping</h2>
							<p className="workspace-muted">Map objects and fields between Salesforce and {crm.label}</p>

							<div className="crm-step">
								<h3>Step 1: Select Objects</h3>
								<p className="workspace-muted">Choose which objects to map between the two systems</p>
								<div className="crm-object-row">
									<label>
										<span className="crm-object-label"><span className="integration-badge is-small is-salesforce" aria-hidden="true">S</span>Salesforce Object</span>
										<select value={sfObject} onChange={(event) => changeSfObject(event.target.value)}>
											<option value="">Select Salesforce object...</option>
											{syncObjects.map((name) => <option key={name} value={name}>{name}</option>)}
										</select>
									</label>
									<ArrowLeftRight size={18} className="crm-swap" aria-hidden="true" />
									<label>
										<span className="crm-object-label"><AppBadge provider={provider} small />{crm.label} Object</span>
										<select value={crmObject} onChange={(event) => changeCrmObject(event.target.value)}>
											<option value="">Select {crm.label} object...</option>
											{crmObjects.map((name) => <option key={name} value={name}>{name}</option>)}
										</select>
									</label>
								</div>
							</div>

							{sfObject && crmObject && (
								<div className="crm-step">
									<div className="crm-step-header">
										<div>
											<h3>Step 2: Map Fields</h3>
											<p className="workspace-muted">{sfObject} ⇄ {crmObject}</p>
										</div>
										<button type="button" className="workspace-button" onClick={addMapping}>+ New Mapping</button>
									</div>

									{loadingMappings ? (
										<p className="workspace-muted" role="status">Loading mappings…</p>
									) : mappings.length === 0 ? (
										<div className="crm-mapping-empty">
											<p>No field mappings yet</p>
											<button type="button" className="workspace-button" onClick={addMapping}>+ Add your first mapping</button>
										</div>
									) : (
										<div className="crm-mapping-list">
											{mappings.map((row) => {
												const sfType = normalizeType(sfFieldTypes[row.sfField], "sf");
												const crmType = normalizeType(crmFieldTypes[row.crmField], "crm");
												const error = mappingError(row);
												if (row.saved) {
													return (
														<div key={row.key} className="crm-mapping-row is-saved">
															<Lock size={14} aria-hidden="true" />
															<span className="crm-field-name">{row.sfField}</span>
															{sfType && <span className="crm-type-pill">{sfType}</span>}
															<ArrowLeftRight size={14} aria-hidden="true" />
															<span className="crm-field-name">{row.crmField}</span>
															{crmType && <span className="crm-type-pill is-crm">{crmType}</span>}
															<span className="crm-saved-badge">Saved</span>
															<button type="button" className="workspace-icon-button" onClick={() => editMapping(row)} aria-label={`Edit ${row.sfField} mapping`}>
																<Pencil size={14} />
															</button>
															<button type="button" className="workspace-icon-button is-danger" onClick={() => void deleteMapping(row)} aria-label={`Delete ${row.sfField} mapping`}>
																<Trash2 size={14} />
															</button>
														</div>
													);
												}
												return (
													<div key={row.key} className={`crm-mapping-row${error ? " has-error" : ""}`}>
														<span className="crm-field-cell">
															<select aria-label="Salesforce field" value={row.sfField}
																onChange={(event) => updateRow(row.key, { sfField: event.target.value })}>
																<option value="">Select field...</option>
																{fieldOptions(sfFields, row.sfField, "sfField").map((field) => <option key={field} value={field}>{field}</option>)}
															</select>
															{sfType && <span className="crm-type-pill">{sfType}</span>}
														</span>
														<ArrowLeftRight size={14} aria-hidden="true" />
														<span className="crm-field-cell">
															<select aria-label={`${crm.label} field`} value={row.crmField}
																onChange={(event) => updateRow(row.key, { crmField: event.target.value })}>
																<option value="">Select field...</option>
																{fieldOptions(crmFields, row.crmField, "crmField").map((field) => <option key={field} value={field}>{field}</option>)}
															</select>
															{crmType && <span className="crm-type-pill is-crm">{crmType}</span>}
														</span>
														<button type="button" className="workspace-icon-button" onClick={() => cancelRow(row)}
															aria-label={row.originalSfField !== undefined ? "Cancel edit" : "Remove mapping"}>
															<X size={14} />
														</button>
														{error && <p className="crm-mapping-error" role="alert">⚠ {error}</p>}
													</div>
												);
											})}
										</div>
									)}
								</div>
							)}

							<div className="workspace-form-actions">
								<button type="button" className="workspace-button workspace-button-primary"
									disabled={hasErrors || saving || !rowsToSave.length} onClick={() => void saveMappings()}>
									{saving && <LoaderCircle size={14} className="integration-spinner" aria-hidden="true" />}
									{saving ? "Saving…" : "Save"}
								</button>
							</div>
						</>
					)}
				</section>
			</div>
		</div>
	);
}

export default function Integrations() {
	const [integrations, setIntegrations] = useState<Integration[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [selected, setSelected] = useState<string | null>(null);
	const [confirmDisconnect, setConfirmDisconnect] = useState<string | null>(null);
	const mounted = useRef(true);

	const loadIntegrations = useCallback(async () => {
		try {
			const result = await integrationRequest<Integration[]>("apps", "GET");
			if (mounted.current) {
				setIntegrations(result ?? []);
				setError("");
			}
		} catch (cause) {
			if (mounted.current) setError(errorMessage(cause, "Unable to load integrations."));
		} finally {
			if (mounted.current) setLoading(false);
		}
	}, []);

	useEffect(() => {
		mounted.current = true;
		void loadIntegrations();
		return () => { mounted.current = false; };
	}, [loadIntegrations]);

	// The OAuth callback page posts { provider, status: "connected" } to the window that opened it.
	useEffect(() => {
		let timer: number | undefined;
		function handleMessage(event: MessageEvent) {
			const data = event.data as { status?: string; provider?: string } | null;
			if (data?.status !== "connected" || !data.provider) return;
			const provider = data.provider;
			setBusy(true);
			timer = window.setTimeout(async () => {
				await loadIntegrations();
				if (!mounted.current) return;
				setBusy(false);
				setSelected(provider);
			}, 1500);
		}
		window.addEventListener("message", handleMessage);
		return () => {
			window.removeEventListener("message", handleMessage);
			window.clearTimeout(timer);
		};
	}, [loadIntegrations]);

	async function connect(provider: string) {
		// Open the window during the click so popup blockers allow it, then point it at the provider login.
		const popup = window.open("", "_blank");
		try {
			const { url } = await integrationRequest<{ url: string }>(`auth-url?provider=${encodeURIComponent(provider)}`, "GET");
			if (popup) popup.location.href = url;
			else window.open(url, "_blank");
		} catch (cause) {
			popup?.close();
			toast.error("Error", { description: errorMessage(cause, `Unable to start the ${crmConfig(provider).label} connection.`) });
		}
	}

	async function disconnect(provider: string) {
		setConfirmDisconnect(null);
		setBusy(true);
		try {
			await integrationRequest("disconnect", "POST", { provider });
			setIntegrations((items) => items.map((item) => (item.id === provider ? { ...item, connected: false } : item)));
			toast.success("Disconnected", { description: `${crmConfig(provider).label} has been disconnected.` });
		} catch (cause) {
			toast.error("Error", { description: errorMessage(cause, "Disconnect failed.") });
		} finally {
			setBusy(false);
			setSelected(null);
		}
	}

	return (
		<main className="workspace-page integrations-page">
			<Toaster />
			{selected ? (
				<CrmConfiguration
					key={selected}
					provider={selected}
					onBack={() => setSelected(null)}
					onDisconnect={() => setConfirmDisconnect(selected)}
				/>
			) : (
				<>
					<header className="workspace-heading">
						<h1>Connected Apps</h1>
						<p>Connect your favorite tools and streamline your workflow — all in one place.</p>
					</header>

					{error && (
						<div className="workspace-error" role="alert">
							<div>
								<strong>Unable to complete this request.</strong>
								<p>{error}</p>
								<button type="button" className="workspace-button" onClick={() => { setLoading(true); void loadIntegrations(); }}>Try again</button>
							</div>
						</div>
					)}

					{loading ? (
						<div className="workspace-state" role="status">Loading integrations…</div>
					) : integrations.length === 0 && !error ? (
						<div className="workspace-card integrations-empty">
							<Plug size={28} aria-hidden="true" />
							<h2>No integrations available</h2>
							<p className="workspace-muted">No active integrations are configured right now.<br />Contact your administrator to enable them.</p>
							<span className="integrations-admin-badge">Admin access required</span>
						</div>
					) : (
						<div className="integrations-grid">
							{integrations.map((integration) => (
								<article
									key={integration.id}
									className={`integration-app-card${integration.connected ? " is-connected" : ""}`}
									onClick={() => { if (integration.connected) setSelected(integration.id); }}
								>
									<div className="integration-logo"><AppLogo provider={integration.id} fallbackUrl={integration.logo} /></div>
									<h2>{integration.name}</h2>
									<p className="workspace-muted">{crmConfig(integration.id).description}</p>
									<div className="integration-card-footer">
										{integration.connected ? (
											<button type="button" className="integration-connected" onClick={() => setSelected(integration.id)}>
												<Check size={16} aria-hidden="true" />Connected
											</button>
										) : (
											<button type="button" className="workspace-button integration-connect"
												onClick={(event) => { event.stopPropagation(); void connect(integration.id); }}>
												+ Connect App
											</button>
										)}
									</div>
								</article>
							))}
						</div>
					)}
				</>
			)}

			{confirmDisconnect && (
				<div className="integration-backdrop" role="presentation">
					<section className="workspace-card integration-dialog" role="dialog" aria-modal="true" aria-labelledby="disconnect-title">
						<h2 id="disconnect-title">Disconnect {crmConfig(confirmDisconnect).label}?</h2>
						<p className="workspace-muted">Disconnect {confirmDisconnect.toUpperCase()} integration? You will need to connect it again to sync data.</p>
						<div className="workspace-form-actions">
							<button type="button" className="workspace-button" onClick={() => setConfirmDisconnect(null)}>Cancel</button>
							<button type="button" className="workspace-button integration-disconnect" onClick={() => void disconnect(confirmDisconnect)}>
								Disconnect
							</button>
						</div>
					</section>
				</div>
			)}

			{busy && (
				<div className="integration-backdrop" role="status">
					<div className="workspace-card integration-busy">
						<LoaderCircle size={22} className="integration-spinner" aria-hidden="true" />
						Setting up integration…
					</div>
				</div>
			)}
		</main>
	);
}
