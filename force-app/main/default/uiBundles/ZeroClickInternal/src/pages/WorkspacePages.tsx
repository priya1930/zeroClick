import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import {AlertCircle,ArrowDown,ArrowUp,Building2,CalendarDays,Check,ChevronDown,ChevronRight,CircleCheck,CircleDot,Clock,CloudUpload,Columns3,FileSpreadsheet,Flag,Info,LoaderCircle,Lock,Minus,Palette,Pencil,Pin,Plus,RefreshCw,RotateCcw,Search,ShieldCheck,StickyNote,Trash2,TriangleAlert,Upload,UserRound,X,type LucideIcon,
} from "lucide-react";
import { executeGraphQL } from "../api/graphqlClient";
import {
	CSV_PREVIEW_PAGE_SIZE,
	CSV_SAMPLE,
	csvImportRequest,
	parseCsv,
	serializeCsv,
	type BatchJob,
	type CsvRow,
} from "../api/csvImport";
import { invalidateLeadData } from "../api/queryClient";
import {
	LEAD_COLUMNS,
	FIXED_LEAD_COLUMN_KEYS,
	MAX_LEAD_COLUMNS,
	normalizeLeadColumns,
	readLeadColumns,
	saveLeadColumns,
	type LeadColumn,
} from "../api/leadColumns";
import { settingsRequest, taskRestRequest, uiApiRequest } from "../api/salesforce";
import LeadKanbanBoard from "../components/LeadKanbanBoard/LeadKanbanBoard";
import Integrations from "../components/Integrations/Integrations";
import ThemePicker, { ThemeModeSwitch } from "../components/ThemePicker";
import { useAnimatedClose } from "../hooks/useAnimatedClose";
import DateField, { parseIsoDate } from "../components/forms/DateField";
import PopoverSelect, { type SelectOption } from "../components/forms/PopoverSelect";
import Loader from "../components/Loader";
import UserAvatar from "../components/UserAvatar";
import { useUserDirectory } from "../hooks/useUserDirectory";
import "./WorkspacePages.css";

type GraphField<T> = { value?: T | null } | null;
type TaskApiRecord = {
	Id: string;
	Subject__c?: string | null;
	subject__c?: string | null;
	Description__c?: string | null;
	description__c?: string | null;
	ActivityDate?: string | null;
	Status?: string | null;
	Priority?: string | null;
	OwnerId?: string | null;
	Owner?: { Name?: string | null } | null;
};
type TaskApiResponse = { tasks?: TaskApiRecord[]; isAdmin?: boolean };
type AssigneeApiRecord = {
	Id: string;
	Name: string;
	Title?: string | null;
	Department?: string | null;
};
type Note = {
	id: string;
	title: string;
	description: string;
	dueDate: string;
	status: string;
	priority: string;
	ownerId: string;
	ownerName: string;
};
type Assignee = { id: string; name: string; title: string; department: string };
type TeamMemberApiRecord = { id: string; name?: string | null; role?: string | null; department?: string | null };
type TeamMembersResponse = { users?: TeamMemberApiRecord[]; roles?: string[]; departments?: string[] };
type TeamMember = { id: string; name: string; role: string; department: string; initials: string };
type PermissionKey = "create" | "edit" | "delete" | "exportCsv" | "convertLead";
type Permissions = Record<PermissionKey, boolean>;
type SavedFieldsResponse = { fields?: LeadColumn[]; selected?: unknown };
const PERMISSION_OPTIONS: { key: PermissionKey; label: string }[] = [
	{ key: "create", label: "Create" },
	{ key: "edit", label: "Edit" },
	{ key: "delete", label: "Delete" },
	{ key: "exportCsv", label: "Export CSV" },
	{ key: "convertLead", label: "Convert Lead" },
];
const NO_PERMISSIONS: Permissions = { create: false, edit: false, delete: false, exportCsv: false, convertLead: false };
const ALL_PERMISSIONS: Permissions = { create: true, edit: true, delete: true, exportCsv: true, convertLead: true };

function fieldValue<T>(field: GraphField<T>): T | null {
	return field?.value ?? null;
}

function asNote(record: TaskApiRecord): Note {
	return {
		id: record.Id,
		title: record.Subject__c ?? record.subject__c ?? "",
		description: record.Description__c ?? record.description__c ?? "",
		dueDate: record.ActivityDate ?? "",
		status: record.Status ?? "Not Started",
		priority: record.Priority ?? "Normal",
		ownerId: record.OwnerId ?? "",
		ownerName: record.Owner?.Name ?? "",
	};
}

function WorkspacePage({
	title,
	description,
	icon,
	actions,
	children,
}: {
	title: string;
	description: string;
	/** Optional icon tile shown before the title. */
	icon?: ReactNode;
	/** Optional buttons aligned to the right of the heading. */
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<main className="workspace-page">
			<header className={`workspace-heading${icon || actions ? " has-extras" : ""}`}>
				{icon && <span className="workspace-heading-icon" aria-hidden="true">{icon}</span>}
				<div className="workspace-heading-text">
					<h1>{title}</h1>
					<p>{description}</p>
				</div>
				{actions && <div className="workspace-heading-actions">{actions}</div>}
			</header>
			{children}
		</main>
	);
}

function PageError({ message, onRetry }: { message: string; onRetry?: () => void }) {
	return (

		// <div>
		// 	something went wrong ::
		// 	{/* {message} */}
		// </div>
		<div className="workspace-error" role="alert">
			<AlertCircle size={20} aria-hidden="true" />
			<div>
				<strong>Unable to complete this request.</strong>
				<p>{message}</p>
				{onRetry && <button type="button" className="workspace-button" onClick={onRetry}>Try again</button>}
			</div>
		</div>
	);
}

function Progress({ value, label }: { value: number; label: string }) {
	return (
		<div className="workspace-progress" aria-label={label}>
			<div className="workspace-progress-track">
				<div className="workspace-progress-value" style={{ width: `${value}%` }} />
			</div>
			<span>{label}</span>
		</div>
	);
}

export function CsvUploadPage() {
	const [fileName, setFileName] = useState("");
	const [headers, setHeaders] = useState<string[]>([]);
	const [rows, setRows] = useState<CsvRow[]>([]);
	const [previewPage, setPreviewPage] = useState(1);
	const [error, setError] = useState("");
	const [permissionError, setPermissionError] = useState("");
	const [jobsError, setJobsError] = useState("");
	const [isImporting, setIsImporting] = useState(false);
	const [importMessage, setImportMessage] = useState("");
	const [canImport, setCanImport] = useState<boolean | null>(null);
	const [isLoadingPermission, setIsLoadingPermission] = useState(true);
	const [isLoadingJobs, setIsLoadingJobs] = useState(true);
	const [jobs, setJobs] = useState<BatchJob[]>([]);
	const [isDragging, setIsDragging] = useState(false);
	const [editingRow, setEditingRow] = useState<CsvRow | null>(null);
	const [editFields, setEditFields] = useState<Record<string, string>>({});
	const fileInput = useRef<HTMLInputElement>(null);
	const totalPages = Math.max(1, Math.ceil(rows.length / CSV_PREVIEW_PAGE_SIZE));
	const hasMultilineValues = rows.some((row) =>
		headers.some((header) => /[\r\n]/.test(String(row[header] ?? "")))
	);
	const runningJobIds = useMemo(() => jobs
		.filter((job) => !["Completed", "Failed", "Aborted"].includes(job.status))
		.map((job) => job.jobId), [jobs]);

	

	const loadJobs = useCallback(async () => {
		try {
			const data = await csvImportRequest<BatchJob[]>("jobs");
			setJobsError("");
			setJobs(data);
		} catch (cause) {
			setJobsError(cause instanceof Error ? cause.message : "Unable to load CSV import jobs.");
		} finally {
			setIsLoadingJobs(false);
			console.log(isLoadingJobs);
		}
	}, []);
	const checkPermission = useCallback(async () => {
		try {
			const response = await csvImportRequest<{ canImport: boolean }>("permission");
			setPermissionError("");
			setCanImport(response.canImport);
		} catch (cause) {
			setCanImport(null);
			setPermissionError(cause instanceof Error ? cause.message : "Unable to check CSV import access.");
		} finally {
			setIsLoadingPermission(false);
		}
	}, []);

	function refreshJobs() {
		setIsLoadingJobs(true);
		void loadJobs();
	}
	useEffect(() => {
		if (!canImport || runningJobIds.length === 0) return;
	}, [canImport, runningJobIds]);

	useEffect(() => { void checkPermission(); }, [checkPermission]);

	useEffect(() => {
		if (canImport) void loadJobs();
	}, [canImport, loadJobs]);

	useEffect(() => {
		if (!canImport || runningJobIds.length === 0) return;
		let cancelled = false;
		const intervalId = window.setInterval(() => {
			void Promise.all(runningJobIds.map((jobId) =>
				csvImportRequest<BatchJob>(`jobs/${encodeURIComponent(jobId)}`)
			)).then((updates) => {
				if (cancelled) return;
				setJobs((current) => current.map((job) =>
					updates.find((update) => update.jobId === job.jobId) ?? job
				));
				if (updates.some((update) => update.status === "Completed")) invalidateLeadData();
			}).catch((cause: unknown) => {
				if (!cancelled) {
					setJobsError(cause instanceof Error ? cause.message : "Unable to refresh CSV import job status.");
				}
			});
		}, 3000);
		return () => {
			cancelled = true;
			window.clearInterval(intervalId);
		};
	}, [canImport, runningJobIds]);

	const displayedPage = Math.min(previewPage, totalPages);

	async function selectFile(file?: File) {
		if (!file) return;
		setError("");
		setImportMessage("");
		if (!file.name.toLowerCase().endsWith(".csv")) {
			setError("Please select a .csv file.");
			if (fileInput.current) fileInput.current.value = "";
			return;
		}
		try {
			const parsed = parseCsv(await file.text());
			if (parsed.rows.length > 50_000) throw new Error("You can upload up to 50,000 records.");
			setFileName(file.name);
			setHeaders(parsed.headers);
			setRows(parsed.rows);
			setPreviewPage(1);
			setEditingRow(null);
		} catch (cause) {
			setFileName("");
			setHeaders([]);
			setRows([]);
			setPreviewPage(1);
			setError(cause instanceof Error ? cause.message : "Unable to read the CSV file.");
			if (fileInput.current) fileInput.current.value = "";
		}
	}

	function clearPreview() {
		setFileName("");
		setHeaders([]);
		setRows([]);
		setPreviewPage(1);
		setError("");
		setImportMessage("");
		setEditingRow(null);
		setEditFields({});
		if (fileInput.current) fileInput.current.value = "";
	}

	function openEditModal(row: CsvRow) {
		setEditingRow(row);
		setEditFields(Object.fromEntries(headers.map((header) => [header, String(row[header] ?? "")])));
	}

	function saveEditedRow() {
		if (!editingRow) return;
		setRows((current) => current.map((row) =>
			row.id === editingRow.id ? { ...row, ...editFields } : row
		));
		setEditingRow(null);
		setEditFields({});
	}

	// The sample file as rows and columns, for the table in the "Sample CSV" hover card.
	const sample = useMemo(() => parseCsv(CSV_SAMPLE), []);

	function downloadSample() {
		const url = URL.createObjectURL(new Blob([CSV_SAMPLE], { type: "text/csv;charset=utf-8" }));
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = "zeroclick-leads-sample.csv";
		anchor.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 0);
	}

	async function importRows() {
		const firstNameHeader = headers.find((header) => header.toLowerCase() === "firstname");
		const emailHeader = headers.find((header) => header.toLowerCase() === "email");
		const validationErrors = rows.flatMap((row, index) => {
			const rowErrors: string[] = [];
			if (!String(firstNameHeader ? row[firstNameHeader] : "").trim()) rowErrors.push("FirstName is required.");
			const email = String(emailHeader ? row[emailHeader] : "").trim();
			if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) rowErrors.push("Invalid Email format.");
			return rowErrors.length ? [`Row ${index + 1}: ${rowErrors.join(" | ")}`] : [];
		});
		if (validationErrors.length) {
			setError(validationErrors.join("\n"));
			return;
		}
		if (hasMultilineValues) {
			setError("Line breaks inside CSV fields cannot be processed by the existing Salesforce batch importer. Remove line breaks from field values before importing.");
			return;
		}

		setIsImporting(true);
		setError("");
		setJobsError("");
		setImportMessage("");
		try {
			const { jobId } = await csvImportRequest<{ jobId: string }>("", "POST", {
				csvBody: serializeCsv(headers, rows),
			});
			console.log(`CSV import job started: ${jobId}`);
			clearPreview();
			setImportMessage(`CSV import successful.`);
			setIsLoadingJobs(true);
			await loadJobs();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "CSV import failed.");
		} finally {
			setIsImporting(false);
		}
	}

	const csvPageProps = {
		title: "CSV Upload",
		description: "Bulk-import leads into Salesforce from a spreadsheet.",
		icon: <FileSpreadsheet size={20} />,
	};

	if (isLoadingPermission) {
		return <WorkspacePage {...csvPageProps}>
			<Loader size="lg" label="Checking CSV import access…" />
		</WorkspacePage>;
	}

	if (canImport === false) {
		return <WorkspacePage {...csvPageProps}>
			<div className="workspace-empty csv-locked" role="status">
				<div className="workspace-empty-icon"><Lock size={22} /></div>
				<h2>You don't have permission to upload lead data.</h2>
				<p>Please contact your manager to request CSV import access.</p>
			</div>
		</WorkspacePage>;
	}

	if (canImport === null) {
		return <WorkspacePage {...csvPageProps}>
			<PageError message={permissionError || "Unable to check CSV import access."} onRetry={() => { setIsLoadingPermission(true); void checkPermission(); }} />
		</WorkspacePage>;
	}

	// 1 = choose a file, 2 = review rows, 3 = importing / imported.
	const step = isImporting || importMessage ? 3 : rows.length > 0 ? 2 : 1;
	const latestJob = jobs[0];
	const latestProgress = latestJob
		? latestJob.status === "Completed"
			? 100
			: latestJob.total > 0 ? Math.min(100, Math.round((latestJob.processed / latestJob.total) * 100)) : 0
		: 0;

	return (
		<WorkspacePage
			{...csvPageProps}
			actions={
				<div className="csv-sample-hover">
					<button type="button" className="workspace-button" aria-describedby="csv-sample-tooltip" onClick={downloadSample}>
						Sample CSV
					</button>
					<div id="csv-sample-tooltip" className="csv-sample-tooltip" role="tooltip">
						<strong>Example CSV data</strong>
						<p className="csv-sample-caption">One lead per row; the first row holds the column names.</p>
						<div className="csv-sample-grid-wrap">
							<table className="csv-sample-grid">
								<thead>
									<tr>{sample.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr>
								</thead>
								<tbody>
									{sample.rows.map((row) => (
										<tr key={row.id}>
											{sample.headers.map((header) => <td key={header}>{String(row[header] ?? "")}</td>)}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
				</div>
			}
		>
			<ol className="csv-steps" aria-label="Import progress">
				{["Upload file", "Review rows", "Import to Salesforce"].map((label, index) => {
					const number = index + 1;
					const state = number < step ? "is-done" : number === step ? "is-current" : "";
					return (
						<li key={label} className={`csv-step ${state}`} aria-current={number === step ? "step" : undefined}>
							<span className="csv-step-dot">{number < step ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : number}</span>
							<span className="csv-step-label">{label}</span>
						</li>
					);
				})}
			</ol>

			<div className="csv-layout">
				<section className="workspace-card csv-upload-card">
					{error && <PageError message={error} />}
					{importMessage && (
						<div className="csv-success" role="status">
							<CircleCheck size={20} aria-hidden="true" />
							<div>
								<strong>{importMessage}</strong>
								<p>Salesforce is processing the file. Track progress in the import status below.</p>
							</div>
						</div>
					)}

					{!fileName && (
						<label
							className={`csv-dropzone${isDragging ? " is-dragging" : ""}${isImporting ? " is-disabled" : ""}`}
							onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
							onDragOver={(event) => event.preventDefault()}
							onDragLeave={(event) => {
								if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
							}}
							onDrop={(event) => { event.preventDefault(); setIsDragging(false); void selectFile(event.dataTransfer.files[0]); }}
						>
							<span className="csv-dropzone-icon" aria-hidden="true"><CloudUpload size={26} /></span>
							<strong>{isDragging ? "Drop the file to upload" : "Drag and drop your CSV file here"}</strong>
							<span className="csv-dropzone-text">or <span className="csv-dropzone-browse">browse your computer</span></span>
							<span className="csv-dropzone-meta">.csv files only · up to 50,000 records</span>
							<input
								ref={fileInput}
								className="csv-file-input"
								type="file"
								accept=".csv,text/csv"
								aria-label="Choose a CSV file"
								disabled={isImporting}
								onChange={(event) => void selectFile(event.currentTarget.files?.[0])}
							/>
						</label>
					)}

					{fileName && (
						<>
							<div className="csv-file-card">
								<span className="csv-file-icon" aria-hidden="true"><FileSpreadsheet size={20} /></span>
								<div className="csv-file-info">
									<strong>{fileName}</strong>
									<span>{rows.length.toLocaleString()} {rows.length === 1 ? "record" : "records"} · {headers.length} {headers.length === 1 ? "column" : "columns"}</span>
								</div>
								<button type="button" className="workspace-icon-button" disabled={isImporting} aria-label="Remove file" title="Remove file" onClick={clearPreview}>
									<X size={16} aria-hidden="true" />
								</button>
							</div>
							{headers.length > 0 && (
								<div className="csv-columns" aria-label="Detected columns">
									{headers.map((header) => <span key={header} className="csv-column-chip">{header}</span>)}
								</div>
							)}
						</>
					)}

					{rows.length > 0 && (
						<>
							<div className="workspace-table-wrap csv-preview-wrap">
								<table className="workspace-table csv-preview-table">
									<thead><tr><th className="csv-row-number">#</th>{headers.map((header) => <th key={header}>{header}</th>)}<th className="csv-row-actions-head"><span className="workspace-sr-only">Actions</span></th></tr></thead>
									<tbody>{rows.slice((displayedPage - 1) * CSV_PREVIEW_PAGE_SIZE, displayedPage * CSV_PREVIEW_PAGE_SIZE).map((row, index) => (
										<tr key={row.id}>
											<td className="csv-row-number">{(displayedPage - 1) * CSV_PREVIEW_PAGE_SIZE + index + 1}</td>
											{headers.map((header) => <td key={header} className="csv-preview-cell">{String(row[header] ?? "") || <span className="csv-empty-cell">—</span>}</td>)}
											<td className="csv-row-actions">
												<button className="workspace-icon-button" type="button" disabled={isImporting} aria-label={`Edit row ${row.id}`} title="Edit row" onClick={() => openEditModal(row)}><Pencil size={14} /></button>
												<button className="workspace-icon-button is-danger" type="button" disabled={isImporting} aria-label={`Delete row ${row.id}`} title="Delete row" onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}><Trash2 size={14} /></button>
											</td>
										</tr>
									))}</tbody>
								</table>
							</div>
							<div className="workspace-pagination">
								<span>Page {displayedPage} of {totalPages} · {rows.length.toLocaleString()} records</span>
								<div>
									<button type="button" className="workspace-button" disabled={displayedPage <= 1} onClick={() => setPreviewPage((current) => Math.max(1, current - 1))}>Previous</button>
									<button type="button" className="workspace-button" disabled={displayedPage >= totalPages} onClick={() => setPreviewPage((current) => current + 1)}>Next</button>
								</div>
							</div>
							{hasMultilineValues && <p className="csv-warning" role="alert"><TriangleAlert size={15} aria-hidden="true" />Embedded line breaks are not supported by the existing Salesforce batch parser. Remove them before importing.</p>}
							<div className="csv-import-bar">
								<p>Ready to import <strong>{rows.length.toLocaleString()}</strong> {rows.length === 1 ? "lead" : "leads"} into Salesforce.</p>
								<div className="workspace-form-actions">
									<button type="button" className="workspace-button" disabled={isImporting} onClick={clearPreview}>Cancel</button>
									<button type="button" className="workspace-button workspace-button-primary" disabled={isImporting || rows.length === 0 || hasMultilineValues} onClick={() => void importRows()}>
										{isImporting ? <LoaderCircle className="workspace-spin" size={16} /> : <Upload size={16} />}
										{isImporting ? "Importing…" : "Import to Salesforce"}
									</button>
								</div>
							</div>
						</>
					)}
				</section>

				<aside className="workspace-card csv-guide" aria-labelledby="csv-guide-title">
					<h2 id="csv-guide-title"><Info size={16} aria-hidden="true" />Before you upload</h2>
					<ul className="csv-checklist">
						<li><Check size={14} aria-hidden="true" />Use Salesforce Lead API field names as headers (FirstName, LastName, Email, Phone…).</li>
						<li><Check size={14} aria-hidden="true" />FirstName is required for every row.</li>
						<li><Check size={14} aria-hidden="true" />Company defaults to “Not Provided” when blank.</li>
						<li><Check size={14} aria-hidden="true" />Remove line breaks inside cells.</li>
						<li><Check size={14} aria-hidden="true" />Up to 50,000 records per file.</li>
					</ul>
				</aside>
			</div>

			{latestJob ? (
				<section className="workspace-card csv-job-card" aria-labelledby="csv-job-title">
					<div className="csv-job-header">
						<div>
							<h2 id="csv-job-title">Latest import</h2>
							<p className="workspace-muted csv-job-id">Job {latestJob.jobId}</p>
						</div>
						<span className={`csv-job-status is-${latestJob.status.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{latestJob.status}</span>
						<button type="button" className="workspace-icon-button" aria-label="Refresh import status" title="Refresh" onClick={refreshJobs}>
							<RefreshCw size={15} aria-hidden="true" />
						</button>
					</div>
					{jobsError && <PageError message={jobsError} onRetry={refreshJobs} />}
					<Progress value={latestProgress} label={`${latestProgress}%`} />
					<dl className="csv-job-stats">
						<div><dt>Processed</dt><dd>{latestJob.processed.toLocaleString()}</dd></div>
						<div><dt>Total records</dt><dd>{latestJob.total.toLocaleString()}</dd></div>
						<div className={latestJob.errors ? "has-errors" : undefined}><dt>Errors</dt><dd>{latestJob.errors.toLocaleString()}</dd></div>
					</dl>
					<dl className="csv-job-meta">
						<div><dt>Created by</dt><dd>{latestJob.createdByName || "—"}</dd></div>
						<div><dt>Started</dt><dd>{latestJob.createdDate ? new Date(latestJob.createdDate).toLocaleString() : "—"}</dd></div>
						<div><dt>Completed</dt><dd>{latestJob.completedDate ? new Date(latestJob.completedDate).toLocaleString() : "—"}</dd></div>
					</dl>
				</section>
			) : null}

			{editingRow && (
				<div className="lead-action-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingRow(null); }}>
					<section className="lead-action-dialog csv-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="csv-edit-title">
						<header className="lead-action-dialog-header">
							<div>
								<h2 id="csv-edit-title">Edit row {editingRow.id}</h2>
								<p>Changes apply to this preview before you import.</p>
							</div>
							<button type="button" className="lead-action-close" aria-label="Close" onClick={() => setEditingRow(null)}><X size={18} aria-hidden="true" /></button>
						</header>
						<div className="lead-action-dialog-body csv-edit-grid">
							{headers.map((header) => (
								<label key={header} className="zc-field">
									<span className="zc-label">{header}</span>
									<textarea className="zc-textarea" rows={1} value={editFields[header] ?? ""} onChange={(event) => setEditFields((current) => ({ ...current, [header]: event.target.value }))} />
								</label>
							))}
						</div>
						<footer className="lead-action-dialog-footer">
							<button type="button" className="lead-action-secondary" onClick={() => setEditingRow(null)}>Cancel</button>
							<button type="button" className="lead-action-primary" onClick={saveEditedRow}><Check size={15} aria-hidden="true" />Save row</button>
						</footer>
					</section>
				</div>
			)}
		</WorkspacePage>
	);
}

type TaskPicklist = { values: string[]; defaultValue: string };
type TaskPicklists = { status: TaskPicklist; priority: TaskPicklist };
type PicklistValuesResponse = { values?: { value: string }[]; defaultValue?: { value?: string } | null };

/** Task Status and Priority values (and defaults) from the org's picklists, default record type. */
async function loadTaskPicklists(): Promise<TaskPicklists> {
	const info = await uiApiRequest<{ defaultRecordTypeId?: string }>("ui-api/object-info/Task", "GET");
	if (!info.defaultRecordTypeId) throw new Error("Salesforce did not return the Task record type.");
	const [status, priority] = await Promise.all(["Status", "Priority"].map(async (field) => {
		const response = await uiApiRequest<PicklistValuesResponse>(
			`ui-api/object-info/Task/picklist-values/${encodeURIComponent(info.defaultRecordTypeId ?? "")}/${field}`,
			"GET"
		);
		const values = (response.values ?? []).map(({ value }) => value).filter(Boolean);
		return { values, defaultValue: response.defaultValue?.value || values[0] || "" };
	}));
	return { status, priority };
}

/** Completed notes (status starting with Complete, e.g. Salesforce Completed) are not flagged as due. */
function isCompleteStatus(status: string): boolean {
	return /^complete/i.test(status.trim());
}
const NOTE_TITLE_MAX = 80;
const NOTE_DESCRIPTION_MAX = 500;

const NOTE_PRIORITY_ICONS: Record<string, LucideIcon | undefined> = {
	high: ArrowUp,
	medium: Minus,
	low: ArrowDown,
};

// Matches the card colours in WorkspacePages.css (.note-priority-* / .note-status.is-*).
const NOTE_PRIORITY_TONES: Record<string, string> = {
	high: "#c62828",
	medium: "#b45309",
	normal: "#1d5fc2",
	low: "#4b5563",
};
const NOTE_STATUS_TONES: Record<string, string> = {
	"not-started": "#8a8f9c",
	"in-progress": "#1d5fc2",
	"waiting-on-someone": "#d97706",
	"waiting-on-someone-else": "#d97706",
	complete: "#15803d",
	completed: "#15803d",
	deferred: "#6b7280",
};

type NoteFormErrors = Partial<Record<"title" | "description" | "dueDate", string>>;

// "Waiting on someone" -> "waiting-on-someone", used to colour the status pill.
function statusSlug(status: string): string {
	return status.toLowerCase().replace(/[^a-z]+/g, "-");
}

function noteInitials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (!parts.length) return "—";
	return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// "2026-10-22" -> "Oct 22": short enough for the card's due-date chip.
function formatShortNoteDate(value: string): string {
	const date = parseIsoDate(value);
	return date ? date.toLocaleDateString(undefined, { day: "numeric", month: "short" }) : value;
}

/** "overdue" / "today" for open notes, so the card can flag them. */
function noteDueState(dueDate: string, status: string): "overdue" | "today" | "" {
	const date = parseIsoDate(dueDate);
	if (!date || isCompleteStatus(status)) return "";
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	if (date.getTime() < today.getTime()) return "overdue";
	if (date.getTime() === today.getTime()) return "today";
	return "";
}

// Custom validation replaces the browser's built-in "required" bubbles.
function validateNote(values: { title: string; description: string; dueDate: string }): NoteFormErrors {
	const errors: NoteFormErrors = {};
	const title = values.title.trim();
	if (!title) errors.title = "Add a title so the note is easy to find.";
	else if (title.length > NOTE_TITLE_MAX) errors.title = `Keep the title to ${NOTE_TITLE_MAX} characters or fewer.`;
	if (values.description.length > NOTE_DESCRIPTION_MAX) {
		errors.description = `Keep the description to ${NOTE_DESCRIPTION_MAX} characters or fewer.`;
	}
	if (values.dueDate && !parseIsoDate(values.dueDate)) errors.dueDate = "Pick a valid date.";
	return errors;
}

export function StickyNotesPage() {
	const [notes, setNotes] = useState<Note[]>([]);
	// Salesforce profile photos for note owners and the assignee picker.
	const { byId: userDirectory } = useUserDirectory();
	const [assignees, setAssignees] = useState<Assignee[]>([]);
	const [assigneeId, setAssigneeId] = useState("");
	const [assigneesLoading, setAssigneesLoading] = useState(true);
	const [assigneeError, setAssigneeError] = useState("");
	const [editingId, setEditingId] = useState("");
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [dueDate, setDueDate] = useState("");
	// Task picklists from Salesforce drive the status and priority choices.
	const [picklists, setPicklists] = useState<TaskPicklists | null>(null);
	const [priority, setPriority] = useState("");
	const [status, setStatus] = useState("");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	// The create/edit form lives in a popup instead of sitting on the page.
	const [formOpen, setFormOpen] = useState(false);
	const [formClosing, requestFormClose] = useAnimatedClose(() => setFormOpen(false));
	const [formErrors, setFormErrors] = useState<NoteFormErrors>({});
	const [submitAttempted, setSubmitAttempted] = useState(false);
	// Board search and filters (client-side over the loaded notes).
	const [noteSearch, setNoteSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [priorityFilter, setPriorityFilter] = useState("");
	const [dueFilter, setDueFilter] = useState<"" | "overdue" | "today">("");
	// Delete confirmation.
	const [pendingDelete, setPendingDelete] = useState<Note | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [deleteClosing, requestDeleteClose] = useAnimatedClose(() => setPendingDelete(null));

	useEffect(() => {
		let active = true;
		loadTaskPicklists()
			.then((loaded) => { if (active) setPicklists(loaded); })
			.catch((cause: unknown) => {
				console.error("Unable to load Task picklists:", cause);
			});
		return () => { active = false; };
	}, []);

	// If the picklists can't be read, offer the values the loaded notes already use.
	const noteStatuses = picklists?.status.values.length
		? picklists.status.values
		: [...new Set(notes.map((note) => note.status).filter(Boolean))];
	const notePriorities = picklists?.priority.values.length
		? picklists.priority.values
		: [...new Set(notes.map((note) => note.priority).filter(Boolean))];
	const defaultStatus = picklists?.status.defaultValue || noteStatuses[0] || "";
	const defaultPriority = picklists?.priority.defaultValue || notePriorities[0] || "";
	const completeStatus = noteStatuses.find(isCompleteStatus) ?? "";

	function openNewNote() {
		setEditingId("");
		setTitle("");
		setDescription("");
		setDueDate("");
		setPriority(defaultPriority);
		setStatus(defaultStatus);
		setAssigneeId("");
		setError("");
		setFormErrors({});
		setSubmitAttempted(false);
		setFormOpen(true);
	}

	function closeForm() {
		if (!saving) requestFormClose();
	}

	function closeDeleteDialog() {
		if (!deleting) requestDeleteClose();
	}

	// Escape closes the open dialog, unless a dropdown inside it is open (Escape closes that first).
	useEffect(() => {
		if (!formOpen && !pendingDelete) return undefined;
		function handleKeyDown(event: KeyboardEvent) {
			if (event.key !== "Escape" || document.querySelector("[data-radix-popper-content-wrapper]")) return;
			if (pendingDelete) closeDeleteDialog();
			else closeForm();
		}
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [formOpen, pendingDelete, saving, deleting]);

	async function loadNotes() {
		setLoading(true);
		setError("");
		try {
			const response = await taskRestRequest<TaskApiResponse>("", "GET");
			if (!Array.isArray(response.tasks)) {
				throw new Error("Salesforce Apex REST returned no task list.");
			}
			setNotes(response.tasks.map(asNote));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to load tasks.");
		} finally {
			setLoading(false);
		}
	}

	async function loadAssignees() {
		setAssigneesLoading(true);
		setAssigneeError("");
		try {
			const users = await taskRestRequest<AssigneeApiRecord[]>("users", "GET");
			if (!Array.isArray(users)) {
				throw new Error("Salesforce returned no assignee records.");
			}
			setAssignees(
				users.map((user) => ({
					id: user.Id,
					name: user.Name,
					title: user.Title ?? "",
					department: user.Department ?? "",
				}))
			);
		} catch (cause) {
			setAssigneeError(
				cause instanceof Error
					? cause.message
					: "Unable to load task assignees."
			);
		} finally {
			setAssigneesLoading(false);
		}
	}

	useEffect(() => { void loadNotes(); void loadAssignees(); }, []);

	// Re-check a field as the user fixes it, once they have tried to submit.
	function revalidate(next: Partial<{ title: string; description: string; dueDate: string }>) {
		if (submitAttempted) setFormErrors(validateNote({ title, description, dueDate, ...next }));
	}

	function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSubmitAttempted(true);
		const errors = validateNote({ title, description, dueDate });
		setFormErrors(errors);
		const firstInvalid = (["title", "description", "dueDate"] as const).find((key) => errors[key]);
		if (firstInvalid) {
			document.getElementById(`note-${firstInvalid}`)?.focus();
			return;
		}
		void saveNote();
	}

	async function saveNote() {
		if (saving) return;
		setSaving(true);
		setError("");
		try {
			const task = {
				subject: title,
				description,
				activityDate: dueDate || null,
				status,
				priority,
				assignTo: assigneeId || null,
			};
			if (editingId) {
				await taskRestRequest("", "PATCH", { taskId: editingId, ...task });
			} else {
				await taskRestRequest("", "POST", task);
			}
			setTitle("");
			setDescription("");
			setDueDate("");
			setAssigneeId("");
			setEditingId("");
			requestFormClose();
			await loadNotes();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to create the task.");
		} finally {
			setSaving(false);
		}
	}

	// function editNote(note: Note) {
	// 	setEditingId(note.id);
	// 	setTitle(note.title);
	// 	setDescription(note.description);
	// 	setDueDate(note.dueDate);
	// 	setStatus(note.status);
	// 	setPriority(note.priority);
	// 	setAssigneeId(note.ownerId);
	// }

	async function changeStatus(note: Note, nextStatus: string) {
		setError("");
		try {
			await taskRestRequest("", "PATCH", { taskId: note.id, status: nextStatus });
			setNotes((current) => current.map((item) => item.id === note.id ? { ...item, status: nextStatus } : item));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to update task status.");
		}
	}

	async function deleteNote(note: Note) {
		if (deleting) return;
		setDeleting(true);
		try {
			await taskRestRequest(`?taskId=${encodeURIComponent(note.id)}`, "DELETE");
			setNotes((current) => current.filter((item) => item.id !== note.id));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to delete the task.");
		} finally {
			setDeleting(false);
			requestDeleteClose();
		}
	}

	function clearNoteFilters() {
		setNoteSearch("");
		setStatusFilter("");
		setPriorityFilter("");
		setDueFilter("");
	}

	function choosePriorityWithKeys(event: React.KeyboardEvent<HTMLDivElement>) {
		const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
		if (!step) return;
		event.preventDefault();
		const index = (notePriorities.indexOf(priority) + step + notePriorities.length) % notePriorities.length;
		setPriority(notePriorities[index]);
		event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${notePriorities[index]}"]`)?.focus();
	}

	const assigneeOptions: SelectOption[] = [
		{ value: "", label: "Me (current user)", description: "Notes are assigned to you by default", leading: <span className="zc-avatar is-me" aria-hidden="true">ME</span> },
		...assignees.map((assignee) => ({
			value: assignee.id,
			label: assignee.name,
			description: assignee.title || assignee.department || undefined,
			leading: userDirectory.get(assignee.id)?.smallPhotoUrl
				? <UserAvatar name={assignee.name} photoUrl={userDirectory.get(assignee.id)?.smallPhotoUrl} className="zc-avatar" />
				: <span className="zc-avatar" aria-hidden="true">{noteInitials(assignee.name)}</span>,
		})),
	];
	const statusOptions: SelectOption[] = noteStatuses.map((value) => ({
		value,
		label: value,
		leading: <span className="zc-dot" style={{ "--dot": NOTE_STATUS_TONES[statusSlug(value)] } as CSSProperties} aria-hidden="true" />,
	}));

	const statusFilterOptions: SelectOption[] = [
		{ value: "", label: "All statuses", leading: <CircleDot size={14} aria-hidden="true" /> },
		...statusOptions,
	];
	const priorityFilterOptions: SelectOption[] = [
		{ value: "", label: "All priorities", leading: <Flag size={14} aria-hidden="true" /> },
		...notePriorities.map((value) => {
			const Icon = NOTE_PRIORITY_ICONS[value.toLowerCase()];
			const tone = NOTE_PRIORITY_TONES[value.toLowerCase()];
			return {
				value,
				label: value,
				leading: Icon
					? <Icon size={14} strokeWidth={2.5} style={{ color: tone }} aria-hidden="true" />
					: <span className="zc-dot" style={{ "--dot": tone } as CSSProperties} aria-hidden="true" />,
			};
		}),
	];

	const searchTerm = noteSearch.trim().toLowerCase();
	const visibleNotes = notes.filter((note) =>
		(!searchTerm || `${note.title} ${note.description} ${note.ownerName}`.toLowerCase().includes(searchTerm))
		&& (!statusFilter || note.status === statusFilter)
		&& (!priorityFilter || note.priority === priorityFilter)
		&& (!dueFilter || noteDueState(note.dueDate, note.status) === dueFilter)
	);
	const filtersActive = Boolean(searchTerm || statusFilter || priorityFilter || dueFilter);
	const overdueCount = notes.filter((note) => noteDueState(note.dueDate, note.status) === "overdue").length;
	const dueTodayCount = notes.filter((note) => noteDueState(note.dueDate, note.status) === "today").length;
	const completeCount = notes.filter((note) => isCompleteStatus(note.status)).length;
	// Summary tiles double as quick filters.
	const noteStats = [
		{ key: "all", label: "All notes", value: notes.length, icon: StickyNote, active: !filtersActive, onClick: clearNoteFilters },
		{ key: "overdue", label: "Overdue", value: overdueCount, icon: Clock, active: dueFilter === "overdue", onClick: () => setDueFilter((current) => current === "overdue" ? "" : "overdue") },
		{ key: "today", label: "Due today", value: dueTodayCount, icon: CalendarDays, active: dueFilter === "today", onClick: () => setDueFilter((current) => current === "today" ? "" : "today") },
		{ key: "complete", label: "Completed", value: completeCount, icon: CircleCheck, active: Boolean(completeStatus) && statusFilter === completeStatus, onClick: () => setStatusFilter((current) => current === completeStatus ? "" : completeStatus) },
	];
	const dueDateState = noteDueState(dueDate, status);

	return (
		<WorkspacePage
			title="Sticky Notes"
			description={loading
				? "Loading your board…"
				: filtersActive
					? `Showing ${visibleNotes.length} of ${notes.length} ${notes.length === 1 ? "task" : "tasks"}`
					: `${notes.length} ${notes.length === 1 ? "task" : "tasks"} pinned`}
			icon={<Pin size={20} />}
		>
			{!loading && notes.length > 0 && (
				<div className="note-stats" role="group" aria-label="Board summary">
					{noteStats.map(({ key, label, value, icon: Icon, active, onClick }) => (
						<button key={key} type="button" className={`note-stat is-${key}${active ? " is-active" : ""}`} aria-pressed={active} onClick={onClick}>
							<span className="note-stat-icon" aria-hidden="true"><Icon size={16} /></span>
							<span className="note-stat-text"><strong>{value}</strong><span>{label}</span></span>
						</button>
					))}
				</div>
			)}

			<div className="note-toolbar">
				<div className="note-toolbar-left">
					<label className="lead-search-field">
						<Search size={15} aria-hidden="true" />
						<input className="lead-search" type="search" aria-label="Search notes" placeholder="Search notes, descriptions, owners…"
							value={noteSearch} onChange={(event) => setNoteSearch(event.target.value)} />
					</label>
					<div className="lead-filter-bar" role="group" aria-label="Note filters">
						<div className={`lead-filter-chip zc-chip-select${statusFilter ? " is-applied" : ""}`}>
							<PopoverSelect id="note-filter-status" ariaLabel="Filter by status" value={statusFilter} options={statusFilterOptions}
								onChange={setStatusFilter} triggerClassName="lead-filter-chip-main" showCaret={!statusFilter} />
							{statusFilter && (
								<button type="button" className="lead-filter-chip-clear" aria-label="Clear status filter" title="Clear filter"
									onClick={() => setStatusFilter("")}><X size={12} strokeWidth={2.5} aria-hidden="true" /></button>
							)}
						</div>
						<div className={`lead-filter-chip zc-chip-select${priorityFilter ? " is-applied" : ""}`}>
							<PopoverSelect id="note-filter-priority" ariaLabel="Filter by priority" value={priorityFilter} options={priorityFilterOptions}
								onChange={setPriorityFilter} triggerClassName="lead-filter-chip-main" showCaret={!priorityFilter} />
							{priorityFilter && (
								<button type="button" className="lead-filter-chip-clear" aria-label="Clear priority filter" title="Clear filter"
									onClick={() => setPriorityFilter("")}><X size={12} strokeWidth={2.5} aria-hidden="true" /></button>
							)}
						</div>
						<button type="button" className="lead-filter-reset" disabled={!filtersActive} onClick={clearNoteFilters}>
							<RotateCcw size={13} aria-hidden="true" />Clear
						</button>
					</div>
				</div>
				<div className="note-toolbar-right">
					<button className="workspace-button workspace-button-primary note-post-button" type="button" onClick={openNewNote}>
						<Plus size={16} aria-hidden="true" />Post a Note
					</button>
				</div>
			</div>

			{formOpen && (
				<div
					className={`lead-action-backdrop${formClosing ? " is-closing" : ""}`}
					role="presentation"
					onMouseDown={(event) => {
						if (event.target === event.currentTarget) closeForm();
					}}
				>
					<section className="lead-action-dialog note-dialog" role="dialog" aria-modal="true" aria-labelledby="note-dialog-title">
						<header className="lead-action-dialog-header">
							<div className="note-dialog-heading">
								<span className="note-dialog-icon" aria-hidden="true"><StickyNote size={18} /></span>
								<div>
									<h2 id="note-dialog-title">{editingId ? "Edit note" : "Post a note"}</h2>
									<p>Pin a task to the board with a due date, priority and owner.</p>
								</div>
							</div>
							<button type="button" className="lead-action-close" onClick={closeForm} disabled={saving} aria-label="Close note form">
								<X size={18} aria-hidden="true" />
							</button>
						</header>
						<form className="note-form" noValidate onSubmit={handleSubmit} aria-busy={saving}>
							<div className="lead-action-dialog-body note-form-body">
								<div className="zc-form-grid">
									<div className="zc-field is-wide">
										<div className="zc-label-row">
											<label className="zc-label" htmlFor="note-title">Title<span className="zc-required" aria-hidden="true">*</span></label>
											<span className={`zc-counter${title.length > NOTE_TITLE_MAX - 10 ? " is-near-limit" : ""}`} aria-hidden="true">{title.length}/{NOTE_TITLE_MAX}</span>
										</div>
										<input id="note-title" className="zc-input" value={title} maxLength={NOTE_TITLE_MAX} autoFocus
											placeholder="e.g. Follow up on the pricing proposal"
											aria-required="true" aria-invalid={Boolean(formErrors.title)} aria-describedby={formErrors.title ? "note-title-error" : undefined}
											onChange={(event) => { setTitle(event.target.value); revalidate({ title: event.target.value }); }} />
										{formErrors.title && <p id="note-title-error" className="zc-field-error"><AlertCircle size={13} aria-hidden="true" />{formErrors.title}</p>}
									</div>

									<div className="zc-field is-wide">
										<div className="zc-label-row">
											<label className="zc-label" htmlFor="note-description">Description<span className="zc-optional">(optional)</span></label>
											<span className={`zc-counter${description.length > NOTE_DESCRIPTION_MAX - 50 ? " is-near-limit" : ""}`} aria-hidden="true">{description.length}/{NOTE_DESCRIPTION_MAX}</span>
										</div>
										<textarea id="note-description" className="zc-textarea" rows={3} value={description} maxLength={NOTE_DESCRIPTION_MAX}
											placeholder="Add details, context or next steps"
											aria-invalid={Boolean(formErrors.description)} aria-describedby={formErrors.description ? "note-description-error" : undefined}
											onChange={(event) => { setDescription(event.target.value); revalidate({ description: event.target.value }); }} />
										{formErrors.description && <p id="note-description-error" className="zc-field-error"><AlertCircle size={13} aria-hidden="true" />{formErrors.description}</p>}
									</div>

									<div className="zc-field">
										<span className="zc-label" id="note-dueDate-label">Due date<span className="zc-optional">(optional)</span></span>
										<DateField id="note-dueDate" value={dueDate} labelledBy="note-dueDate-label"
											invalid={Boolean(formErrors.dueDate)}
											describedBy={formErrors.dueDate ? "note-dueDate-error" : dueDateState ? "note-dueDate-hint" : undefined}
											onChange={(next) => { setDueDate(next); revalidate({ dueDate: next }); }} />
										{formErrors.dueDate
											? <p id="note-dueDate-error" className="zc-field-error"><AlertCircle size={13} aria-hidden="true" />{formErrors.dueDate}</p>
											: dueDateState === "overdue"
												? <p id="note-dueDate-hint" className="zc-field-hint"><Clock size={12} aria-hidden="true" />This date is in the past.</p>
												: dueDateState === "today"
													? <p id="note-dueDate-hint" className="zc-field-hint"><Clock size={12} aria-hidden="true" />Due today.</p>
													: null}
									</div>

									<div className="zc-field">
										<span className="zc-label" id="note-status-label">Status</span>
										<PopoverSelect id="note-status" labelledBy="note-status-label" value={status} options={statusOptions} onChange={setStatus} />
									</div>

									<div className="zc-field is-wide">
										<span className="zc-label" id="note-assignee-label">Assign to</span>
										<PopoverSelect
											id="note-assignee"
											labelledBy="note-assignee-label"
											value={assigneeId}
											options={assigneeOptions}
											onChange={setAssigneeId}
											searchable
											searchPlaceholder="Search people…"
											emptyText="No people match your search"
											disabled={assigneesLoading}
											placeholder={assigneesLoading ? "Loading people…" : "Me (current user)"}
											describedBy={assigneeError ? "note-assignee-error" : undefined}
										/>
										{assigneeError && <p id="note-assignee-error" className="zc-field-hint">Only you can be assigned right now: {assigneeError}</p>}
									</div>

									<div className="zc-field is-wide">
										<span className="zc-label" id="note-priority-label">Priority</span>
										<div className="zc-segmented" role="radiogroup" aria-labelledby="note-priority-label" onKeyDown={choosePriorityWithKeys}>
											{notePriorities.map((value) => {
												const key = value.toLowerCase();
												const Icon = NOTE_PRIORITY_ICONS[key];
												const checked = priority === value;
												return (
													<button key={value} type="button" role="radio" data-value={value} aria-checked={checked} tabIndex={checked ? 0 : -1}
														className="zc-segment" style={{ "--tone": NOTE_PRIORITY_TONES[key] } as CSSProperties}
														onClick={() => setPriority(value)}>
														{Icon ? <Icon size={13} strokeWidth={2.5} aria-hidden="true" /> : <span className="zc-dot" style={{ "--dot": NOTE_PRIORITY_TONES[key] } as CSSProperties} aria-hidden="true" />}
														{value}
													</button>
												);
											})}
										</div>
									</div>
								</div>
								{error && <p className="lead-action-error" role="alert">{error}</p>}
							</div>

							<footer className="lead-action-dialog-footer">
								<button className="lead-action-secondary" type="button" onClick={closeForm} disabled={saving}>Cancel</button>
								<button className="lead-action-primary" type="submit" disabled={saving}>
									{saving ? <LoaderCircle className="lead-action-spinner" size={15} aria-hidden="true" /> : editingId ? <Check size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />}
									{saving ? "Saving…" : editingId ? "Save changes" : "Post note"}
								</button>
							</footer>
						</form>
					</section>
				</div>
			)}

			{pendingDelete && (
				<div
					className={`lead-action-backdrop${deleteClosing ? " is-closing" : ""}`}
					role="presentation"
					onMouseDown={(event) => {
						if (event.target === event.currentTarget) closeDeleteDialog();
					}}
				>
					<section className="lead-action-dialog lead-confirm-dialog is-danger" role="alertdialog" aria-modal="true"
						aria-labelledby="note-delete-title" aria-describedby="note-delete-description" aria-busy={deleting}>
						<header className="lead-action-dialog-header">
							<div className="lead-confirm-heading">
								<span className="lead-confirm-icon is-danger" aria-hidden="true"><TriangleAlert size={18} /></span>
								<h2 id="note-delete-title">Delete note?</h2>
							</div>
							<button type="button" className="lead-action-close" onClick={closeDeleteDialog} disabled={deleting} aria-label="Close dialog">
								<X size={18} aria-hidden="true" />
							</button>
						</header>
						<div className="lead-action-dialog-body" id="note-delete-description">
							<p>Delete <strong>{pendingDelete.title || "Untitled note"}</strong> from the board?</p>
						</div>
						<footer className="lead-action-dialog-footer">
							<button type="button" className="lead-action-secondary" onClick={closeDeleteDialog} disabled={deleting} autoFocus>Cancel</button>
							<button type="button" className="lead-action-danger" onClick={() => void deleteNote(pendingDelete)} disabled={deleting}>
								{deleting ? <LoaderCircle size={15} className="lead-action-spinner" aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}
								{deleting ? "Deleting…" : "Yes, Delete"}
							</button>
						</footer>
					</section>
				</div>
			)}

			{error && !formOpen && <PageError message={error} onRetry={() => void loadNotes()} />}
			{loading ? (
				<Loader size="lg" label="Loading notes…" />
			) : (
				<div className="note-grid">
					{visibleNotes.map((note) => {
						const notePriority = note.priority.toLowerCase();
						const PriorityIcon = NOTE_PRIORITY_ICONS[notePriority];
						const due = noteDueState(note.dueDate, note.status);
						return (
							<article className={`note-card note-priority-${notePriority}${isCompleteStatus(note.status) ? " is-complete" : ""}`} key={note.id}>
								<div className="note-card-top">
									<span className={`note-priority-badge is-${notePriority}`}>
										{PriorityIcon && <PriorityIcon size={12} strokeWidth={2.75} aria-hidden="true" />}
										{note.priority}
									</span>
									<span className={`note-status is-${statusSlug(note.status)}`}>
										<PopoverSelect id={`note-status-${note.id}`} ariaLabel={`Status for ${note.title}`} value={note.status}
											options={statusOptions} onChange={(next) => { if (next !== note.status) void changeStatus(note, next); }}
											triggerClassName="note-status-trigger" />
									</span>
								</div>
								<h2>{note.title || "Untitled note"}</h2>
								<p>{note.description || "No description."}</p>
								<div className="note-card-footer">
									<span className="note-owner" title={note.ownerName ? `Assigned to ${note.ownerName}` : "Unassigned"}>
										{userDirectory.get(note.ownerId)?.smallPhotoUrl
											? <UserAvatar name={note.ownerName} photoUrl={userDirectory.get(note.ownerId)?.smallPhotoUrl} className="note-avatar" />
											: <span className="note-avatar" aria-hidden="true">{noteInitials(note.ownerName)}</span>}
										<span className="note-owner-name">{note.ownerName || "Unassigned"}</span>
									</span>
									{note.dueDate && (
										<span className={`note-due${due ? ` is-${due}` : ""}`}>
											{due === "overdue" ? <Clock size={13} aria-hidden="true" /> : <CalendarDays size={13} aria-hidden="true" />}
											{due === "overdue" ? "Overdue · " : due === "today" ? "Today · " : ""}
											{formatShortNoteDate(note.dueDate)}
										</span>
									)}
									<button className="note-delete" type="button" aria-label={`Delete ${note.title}`} title="Delete note" onClick={() => setPendingDelete(note)}>
										<Trash2 size={14} aria-hidden="true" />
									</button>
								</div>
							</article>
						);
					})}
					{notes.length > 0 && visibleNotes.length === 0 && (
						<div className="workspace-empty note-empty">
							<div className="workspace-empty-icon"><Search size={22} /></div>
							<h2>No notes match</h2>
							<p>Try a different search or clear the filters.</p>
							<button className="workspace-button" type="button" onClick={clearNoteFilters}>
								<RotateCcw size={15} aria-hidden="true" />Clear filters
							</button>
						</div>
					)}
					{notes.length === 0 && (
						<div className="workspace-empty note-empty">
							<div className="workspace-empty-icon"><StickyNote size={24} /></div>
							<h2>No notes pinned yet</h2>
							<p>Post a note to track follow-ups and ideas.</p>
							<button className="workspace-button workspace-button-primary" type="button" onClick={openNewNote}>
								<Plus size={16} aria-hidden="true" />Post a Note
							</button>
						</div>
					)}
				</div>
			)}
		</WorkspacePage>
	);
}

export function KanbanPage() {
	return (
		<WorkspacePage title="Kanban View" description="">
			<LeadKanbanBoard />
		</WorkspacePage>
	);
}

export function IntegrationsPage() {
	return <Integrations />;
}

type CurrentUserProfile = {
	id: string;
	name: string;
	email: string;
};

const CURRENT_USER_QUERY = `
	query CurrentUserProfile {
		uiapi {
			currentUser {
				Id
				Name { value }
				Email { value }
			}
		}
	}`;

async function getCurrentUser(): Promise<CurrentUserProfile> {
	const data = await executeGraphQL<{
		uiapi?: {
			currentUser?: {
				Id?: string;
				Name?: GraphField<string>;
				Email?: GraphField<string>;
			} | null;
		} | null;
	}, Record<string, never>>(CURRENT_USER_QUERY);
	const user = data.uiapi?.currentUser;
	if (!user?.Id) {
		throw new Error("Salesforce did not return the logged-in user's profile.");
	}

	return {
		id: user.Id,
		name: fieldValue(user.Name ?? null) ?? "",
		email: fieldValue(user.Email ?? null) ?? "",
	};
}

export function ProfilePage() {
	const [user, setUser] = useState<CurrentUserProfile | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		let cancelled = false;
		getCurrentUser()
			.then((currentUser) => {
				if (!cancelled) setUser(currentUser);
			})
			.catch((cause: unknown) => {
				if (!cancelled) {
					setError(cause instanceof Error ? cause.message : "Unable to load user details.");
				}
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => { cancelled = true; };
	}, []);

	return (
		<WorkspacePage title="Profile" description="">
			{loading ? <p className="workspace-state" role="status">Loading profile…</p> : error ? (
				<PageError message={error} />
			) : user ? (
				<section className="workspace-card">
					<h2>Welcome, {user.name || "Salesforce user"}</h2>
					<p><strong>Email:</strong> {user.email || "No email address available."}</p>
				</section>
			) : null}
		</WorkspacePage>
	);
}

function asTeamMember(record: TeamMemberApiRecord): TeamMember {
	const name = record.name ?? "";
	const initials = name.trim().split(/\s+/).map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase();
	return {
		id: record.id,
		name: name || "Unknown",
		role: record.role || "No Role",
		department: record.department || "No Department",
		initials: initials || "??",
	};
}

function PermissionAssignment() {
	const [users, setUsers] = useState<TeamMember[]>([]);
	const { byId: userDirectory } = useUserDirectory();
	const [roles, setRoles] = useState<string[]>([]);
	const [departments, setDepartments] = useState<string[]>([]);
	const [search, setSearch] = useState("");
	const [roleFilter, setRoleFilter] = useState("");
	const [deptFilter, setDeptFilter] = useState("");
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
	const [permissions, setPermissions] = useState<Permissions>(NO_PERMISSIONS);
	const [originalPermissions, setOriginalPermissions] = useState<Permissions>(NO_PERMISSIONS);
	const [loading, setLoading] = useState(true);
	const [loadingAccess, setLoadingAccess] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const accessRequest = useRef(0);

	useEffect(() => {
		let cancelled = false;
		settingsRequest<TeamMembersResponse>("team-members", "GET")
			.then((data) => {
				if (cancelled) return;
				setUsers((data.users ?? []).map(asTeamMember));
				setRoles([...(data.roles ?? [])].sort());
				setDepartments([...(data.departments ?? [])].sort());
			})
			.catch((cause: unknown) => {
				if (!cancelled) setError(cause instanceof Error ? cause.message : "Failed to load team members.");
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => { cancelled = true; };
	}, []);

	const term = search.trim().toLowerCase();
	const filteredUsers = users.filter((user) =>
		(!term || user.name.toLowerCase().includes(term)) &&
		(!roleFilter || user.role === roleFilter) &&
		(!deptFilter || user.department === deptFilter)
	);
	const selectedCount = selectedIds.size;
	const hasChanges = selectedCount > 0 &&
		PERMISSION_OPTIONS.some(({ key }) => permissions[key] !== originalPermissions[key]);

	function applyPermissions(next: Permissions) {
		setPermissions(next);
		setOriginalPermissions(next);
	}

	// One member loads their saved access; several start blank so the same access is applied to all.
	function syncPermissions(nextSelected: Set<string>) {
		const requestId = ++accessRequest.current;
		setLoadingAccess(false);
		if (nextSelected.size !== 1) {
			applyPermissions(NO_PERMISSIONS);
			return;
		}
		const [userId] = nextSelected;
		setLoadingAccess(true);
		settingsRequest<Partial<Permissions>>(`access/${encodeURIComponent(userId)}`, "GET")
			.then((access) => {
				if (requestId !== accessRequest.current) return;
				applyPermissions({
					create: Boolean(access.create),
					edit: Boolean(access.edit),
					delete: Boolean(access.delete),
					exportCsv: Boolean(access.exportCsv),
					convertLead: Boolean(access.convertLead),
				});
			})
			.catch((cause: unknown) => {
				if (requestId !== accessRequest.current) return;
				setError(cause instanceof Error ? cause.message : "Failed to load permissions.");
			})
			.finally(() => {
				if (requestId === accessRequest.current) setLoadingAccess(false);
			});
	}

	function changeSelection(nextSelected: Set<string>) {
		setSelectedIds(nextSelected);
		setError("");
		setMessage("");
		syncPermissions(nextSelected);
	}

	function toggleUser(userId: string, checked: boolean) {
		const next = new Set(selectedIds);
		if (checked) next.add(userId);
		else next.delete(userId);
		changeSelection(next);
	}

	function selectAll() {
		changeSelection(new Set([...selectedIds, ...filteredUsers.map(({ id }) => id)]));
	}

	function clearFilters() {
		setSearch("");
		setRoleFilter("");
		setDeptFilter("");
	}

	function resetAll() {
		changeSelection(new Set());
		clearFilters();
	}

	function updatePermissions(next: Permissions) {
		setPermissions(next);
		setMessage("");
	}

	async function savePermissions() {
		const userIds = [...selectedIds];
		if (!userIds.length || !hasChanges) return;
		setSaving(true);
		setError("");
		setMessage("");
		try {
			await settingsRequest("access", "POST", {
				userIds,
				canCreate: permissions.create,
				canEdit: permissions.edit,
				canDelete: permissions.delete,
				canExportCsv: permissions.exportCsv,
				canConvertLead: permissions.convertLead,
			});
			setOriginalPermissions(permissions);
			setMessage(`Permissions updated for ${userIds.length} member(s).`);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Failed to update permissions.");
		} finally {
			setSaving(false);
		}
	}

	return (
		<section className="workspace-card field-settings">
			<div className="workspace-section-heading">
				<div>
					<span className="settings-card-eyebrow">Team access</span>
					<h2>Permission Assignment</h2>
					<p className="workspace-muted">Choose team members, then grant or revoke their Lead actions.</p>
				</div>
			</div>
			{error && <PageError message={error} />}
			{/* Same search bar and filter chips as the Leads page (styles/controls.css) */}
			<div className="permission-filters">
				<label className="lead-search-field">
					<Search size={15} aria-hidden="true" />
					<input className="lead-search" type="search" aria-label="Search members" placeholder="Search members…"
						value={search} onChange={(event) => setSearch(event.target.value)} />
				</label>
				<div className="lead-filter-bar" role="group" aria-label="Member filters">
					<div className={`lead-filter-chip lead-filter-select${roleFilter ? " is-applied" : ""}`}>
						<UserRound size={14} aria-hidden="true" />
						<select aria-label="Filter by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
							<option value="">All roles</option>
							{roles.map((role) => <option key={role} value={role}>{role}</option>)}
						</select>
						{roleFilter
							? <button type="button" className="lead-filter-chip-clear" aria-label="Clear role filter" title="Clear filter"
								onClick={() => setRoleFilter("")}><X size={12} strokeWidth={2.5} aria-hidden="true" /></button>
							: <ChevronDown className="lead-filter-select-caret" size={13} aria-hidden="true" />}
					</div>
					<div className={`lead-filter-chip lead-filter-select${deptFilter ? " is-applied" : ""}`}>
						<Building2 size={14} aria-hidden="true" />
						<select aria-label="Filter by department" value={deptFilter} onChange={(event) => setDeptFilter(event.target.value)}>
							<option value="">All departments</option>
							{departments.map((department) => <option key={department} value={department}>{department}</option>)}
						</select>
						{deptFilter
							? <button type="button" className="lead-filter-chip-clear" aria-label="Clear department filter" title="Clear filter"
								onClick={() => setDeptFilter("")}><X size={12} strokeWidth={2.5} aria-hidden="true" /></button>
							: <ChevronDown className="lead-filter-select-caret" size={13} aria-hidden="true" />}
					</div>
					<button type="button" className="lead-filter-reset" onClick={clearFilters}
						disabled={!search && !roleFilter && !deptFilter}>
						<RotateCcw size={13} aria-hidden="true" />Clear
					</button>
				</div>
			</div>
			{loading ? (
				<Loader label="Loading team members…" />
			) : (
				<div className="lead-fieldset-panels">
					<div className="lead-fieldset-panel">
						<h3>Team Members <span>{selectedCount} of {filteredUsers.length} selected</span></h3>
						<div className="permission-list-actions">
							<button type="button" className="workspace-link-button" onClick={selectAll}
								disabled={!filteredUsers.length}>Select All</button>
							<button type="button" className="workspace-link-button"
								onClick={() => changeSelection(new Set())}>Clear</button>
						</div>
						<div className="lead-fieldset-list">
							{filteredUsers.map((user) => (
								<label key={user.id} className="permission-item">
									<input type="checkbox" checked={selectedIds.has(user.id)}
										onChange={(event) => toggleUser(user.id, event.target.checked)} />
									{userDirectory.get(user.id)?.smallPhotoUrl
										? <UserAvatar name={user.name} photoUrl={userDirectory.get(user.id)?.smallPhotoUrl} className="permission-avatar" />
										: <span className="permission-avatar" aria-hidden="true">{user.initials}</span>}
									<span className="permission-user">
										<strong>{user.name}</strong>
										<small>{user.role}</small>
									</span>
								</label>
							))}
							{filteredUsers.length === 0 && <p className="workspace-muted">No users found.</p>}
						</div>
					</div>
					<div className="lead-fieldset-panel">
						<h3>Permissions</h3>
						{selectedCount === 0 ? (
							<p className="workspace-muted">Select members to assign permissions.</p>
						) : (
							<>
								<p className="workspace-muted">
									{loadingAccess ? "Loading current permissions…" : `Applying to ${selectedCount} member(s).`}
								</p>
								<div className="lead-fieldset-list">
									{PERMISSION_OPTIONS.map(({ key, label }) => (
										<label key={key} className="permission-item">
											<input type="checkbox" checked={permissions[key]} disabled={loadingAccess}
												onChange={(event) => updatePermissions({ ...permissions, [key]: event.target.checked })} />
											<span>{label}</span>
										</label>
									))}
								</div>
								<div className="permission-list-actions">
									<button type="button" className="workspace-button" disabled={loadingAccess}
										onClick={() => updatePermissions(ALL_PERMISSIONS)}>
										<Check size={14} aria-hidden="true" />Grant All
									</button>
									<button type="button" className="workspace-button" disabled={loadingAccess}
										onClick={() => updatePermissions(NO_PERMISSIONS)}>
										Revoke All
									</button>
								</div>
							</>
						)}
					</div>
				</div>
			)}
			<div className="workspace-form-actions">
				<button type="button" className="workspace-button" disabled={saving} onClick={resetAll}>
					Cancel
				</button>
				<button type="button" className="workspace-button workspace-button-primary"
					disabled={!hasChanges || saving || loadingAccess} onClick={() => void savePermissions()}>
					{saving ? "Saving…" : "Save"}
				</button>
			</div>
			{message && <p className="workspace-success" role="status"><Check size={16} />{message}</p>}
		</section>
	);
}

async function loadUiApiLeadFields(): Promise<LeadColumn[]> {
	const objectInfo = await uiApiRequest<{
		fields?: Record<string, { label?: string; dataType?: string }>;
	}>("ui-api/object-info/Lead", "GET");
	if (!objectInfo.fields || Object.keys(objectInfo.fields).length === 0) {
		throw new Error("Salesforce returned no Lead field metadata.");
	}
	const supportedTypes = new Set([
		"Boolean", "Currency", "Date", "DateTime", "Double", "Email",
		"EncryptedString", "Int", "Long", "MultiPicklist", "Percent",
		"Phone", "Picklist", "Reference", "String", "TextArea", "Time", "Url",
	]);
	const fields = Object.entries(objectInfo.fields ?? {})
		.filter(([apiName, field]) =>
			/^[A-Za-z][A-Za-z0-9_]*$/.test(apiName) &&
			(!field.dataType || supportedTypes.has(field.dataType)) &&
			Boolean(field.label)
		)
		.map(([apiName, field]) => ({ apiName, label: field.label || apiName }));
	return [...new Map(
		[...LEAD_COLUMNS, ...fields].map((field) => [field.apiName, field])
	).values()];
}

type SettingsSection = "general" | "access" | "columns";

const SETTINGS_SECTIONS: { id: SettingsSection; label: string; icon: LucideIcon }[] = [
	{ id: "general", label: "General", icon: Palette },
	{ id: "access", label: "Team access", icon: ShieldCheck },
	{ id: "columns", label: "Lead columns", icon: Columns3 },
];

export function SettingsPage() {
	const [section, setSection] = useState<SettingsSection>("general");
	const [availableFields, setAvailableFields] = useState<LeadColumn[]>(LEAD_COLUMNS);
	const [selected, setSelected] = useState<LeadColumn[]>(() => readLeadColumns(LEAD_COLUMNS));
	const [initialSelected, setInitialSelected] = useState<LeadColumn[]>(() => readLeadColumns(LEAD_COLUMNS));
	const [loadingFields, setLoadingFields] = useState(true);
	const [draggedField, setDraggedField] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState(false);
	const [saving, setSaving] = useState(false);
	const [serverBacked, setServerBacked] = useState(false);

	useEffect(() => {
		let cancelled = false;
		async function loadFields() {
			try {
				let combinedFields: LeadColumn[];
				let savedFields: LeadColumn[];
				let fromServer = false;
				try {
					// Same source as the LWC: the zeroClickDashboardFields field set and the user's saved columns.
					const data = await settingsRequest<SavedFieldsResponse>("fields", "GET");
					if (!data.fields?.length) throw new Error("The Lead field set returned no fields.");
					combinedFields = [...new Map(
						[...LEAD_COLUMNS.filter(({ apiName }) => FIXED_LEAD_COLUMN_KEYS.includes(apiName)), ...data.fields]
							.map((field) => [field.apiName, field])
					).values()];
					const serverSelection = Array.isArray(data.selected) && data.selected.length > 0
						? normalizeLeadColumns(data.selected, combinedFields)
						: [];
					savedFields = serverSelection.length ? serverSelection : readLeadColumns(combinedFields);
					fromServer = true;
				} catch {
					combinedFields = await loadUiApiLeadFields();
					savedFields = readLeadColumns(combinedFields);
				}
				if (cancelled) return;
				if (fromServer) saveLeadColumns(savedFields);
				setServerBacked(fromServer);
				setAvailableFields(combinedFields);
				setSelected(savedFields);
				setInitialSelected(savedFields);
			} catch (cause) {
				if (!cancelled) {
					setError(cause instanceof Error ? cause.message : "Unable to load Lead fields.");
				}
			} finally {
				if (!cancelled) setLoadingFields(false);
			}
		}
		void loadFields();
		return () => { cancelled = true; };
	}, []);

	const selectedNames = new Set(selected.map(({ apiName }) => apiName));
	const available = availableFields.filter(({ apiName }) => !selectedNames.has(apiName));
	const isDirty = JSON.stringify(selected) !== JSON.stringify(initialSelected);

	function markChanged(next: LeadColumn[]) {
		setSelected(next);
		setSaved(false);
		setError("");
	}

	function handleDropAvailable(event: DragEvent<HTMLDivElement>) {
		event.preventDefault();
		const apiName = draggedField;
		const field = available.find((item) => item.apiName === apiName);
		if (!field || selected.length >= MAX_LEAD_COLUMNS) {
			if (field) setError(`You can select a maximum of ${MAX_LEAD_COLUMNS} fields.`);
			setDraggedField(null);
			return;
		}
		markChanged([...selected, field]);
		setDraggedField(null);
	}

	function handleReorder(apiName: string) {
		if (!draggedField || FIXED_LEAD_COLUMN_KEYS.includes(draggedField) ||
			FIXED_LEAD_COLUMN_KEYS.includes(apiName) || draggedField === apiName) return;
		const from = selected.findIndex((field) => field.apiName === draggedField);
		const to = selected.findIndex((field) => field.apiName === apiName);
		if (from < 0 || to < 0) return;
		const reordered = [...selected];
		const [field] = reordered.splice(from, 1);
		reordered.splice(to, 0, field);
		markChanged(reordered);
		setDraggedField(null);
	}

	function removeField(apiName: string) {
		if (FIXED_LEAD_COLUMN_KEYS.includes(apiName)) return;
		markChanged(selected.filter((field) => field.apiName !== apiName));
	}

	async function saveFields() {
		if (selected.length > MAX_LEAD_COLUMNS) {
			setError(`You can save only up to ${MAX_LEAD_COLUMNS} fields.`);
			return;
		}
		setError("");
		setSaving(true);
		try {
			if (serverBacked) {
				await settingsRequest("fields", "POST", {
					selectedFields: selected.map(({ apiName, label }) => ({ apiName, label })),
				});
			}
			saveLeadColumns(selected);
			setInitialSelected(selected);
			setSaved(true);
		} catch (cause) {
			setSaved(false);
			setError(cause instanceof Error ? cause.message : "Failed to save selected fields.");
		} finally {
			setSaving(false);
		}
	}

	return (
		<main className="workspace-page settings-page">
			<header className="settings-hero">
				<span className="settings-eyebrow"><Palette size={14} aria-hidden="true" />Workspace preferences</span>
				<h1>Settings</h1>
				<p>Tune ZeroClick to fit the way your team works.</p>
			</header>

			<div className="settings-layout">
				<nav className="settings-nav" aria-label="Settings sections">
					{SETTINGS_SECTIONS.map(({ id, label, icon: Icon }) => (
						<button
							key={id}
							type="button"
							className={`settings-nav-item${section === id ? " is-active" : ""}`}
							aria-current={section === id ? "page" : undefined}
							onClick={() => setSection(id)}
						>
							<Icon size={17} aria-hidden="true" />
							<span>{label}</span>
							<ChevronRight size={15} className="settings-nav-chevron" aria-hidden="true" />
						</button>
					))}
				</nav>

				<div className="settings-content">
			{section === "general" && (
			<section className="settings-card" aria-labelledby="settings-appearance-title">
				<header className="settings-card-head">
					<span className="settings-card-eyebrow">Appearance</span>
					<h2 id="settings-appearance-title">Make it yours</h2>
				</header>
				<div className="settings-row">
					<div className="settings-row-text">
						<strong>Theme</strong>
						<span>Choose how ZeroClick looks on this device.</span>
					</div>
					<ThemeModeSwitch />
				</div>
				<div className="settings-row is-stacked">
					<div className="settings-row-text">
						<strong>Accent color</strong>
						<span>Used for buttons, highlights and navigation. Saved in this browser.</span>
					</div>
					<ThemePicker variant="full" />
				</div>
				<div className="settings-row">
					<div className="settings-row-text">
						<strong>Preview</strong>
						<span>How your choices look on everyday controls.</span>
					</div>
					<div className="theme-preview" aria-label="Theme preview">
						<button type="button" className="workspace-button workspace-button-primary" tabIndex={-1}>Primary action</button>
						<button type="button" className="workspace-button" tabIndex={-1}>Secondary</button>
						<span className="theme-preview-chip">Open lead</span>
						<span className="theme-preview-link">Linked record</span>
					</div>
				</div>
			</section>
			)}

			{section === "access" && <PermissionAssignment />}

			{section === "columns" && (<>
			{error && <PageError message={error} />}
			<section className="workspace-card field-settings">
				<div className="workspace-section-heading">
					<div>
						<span className="settings-card-eyebrow">Lead columns</span>
						<h2>Lead Fieldset Builder</h2>
						<p className="workspace-muted">Drag fields to choose and order the columns shown in the Leads table. Name and Company are fixed; select up to {MAX_LEAD_COLUMNS} fields.</p>
					</div>
				</div>
				{loadingFields ? (
					<Loader label="Loading available Lead fields…" />
				) : (
					<div className="lead-fieldset-panels">
						<div className="lead-fieldset-panel"
							onDragOver={(event) => event.preventDefault()}
							onDrop={handleDropAvailable}>
							<h3>Available Fields
								{/* <span>{available.length}</span> */}
							</h3>
							<div className="lead-fieldset-list">
								{available.map((field) => (
									<div key={field.apiName} className="lead-fieldset-item" draggable
										onDragStart={() => setDraggedField(field.apiName)}>
										<span className="lead-field-grip" aria-hidden="true">⠿</span>
										<span>{field.label}</span>
									</div>
								))}
								{available.length === 0 && <p className="workspace-muted">All available fields are selected.</p>}
							</div>
						</div>
						<div className="lead-fieldset-panel"
							onDragOver={(event) => event.preventDefault()}
							onDrop={handleDropAvailable}>
							<h3>Selected Fields <span>{selected.length}/{MAX_LEAD_COLUMNS}</span></h3>
							<div className="lead-fieldset-list">
								{selected.map((field) => {
									const fixed = FIXED_LEAD_COLUMN_KEYS.includes(field.apiName);
									return (
										<div key={field.apiName} className={`lead-fieldset-item${fixed ? " is-fixed" : ""}`}
											draggable={!fixed}
											onDragStart={() => setDraggedField(field.apiName)}
											onDragOver={(event) => event.preventDefault()}
											onDrop={(event) => { event.preventDefault(); event.stopPropagation(); handleReorder(field.apiName); }}>
											<span className="lead-field-grip" aria-hidden="true">{fixed ? "•" : "⠿"}</span>
											<span>{field.label}</span>
											{!fixed && <button type="button" className="workspace-icon-button"
												onClick={() => removeField(field.apiName)} aria-label={`Remove ${field.label}`}>×</button>}
										</div>
									);
								})}
							</div>
						</div>
					</div>  
				)}
				<div className="workspace-form-actions">
					<button type="button" className="workspace-button"
						disabled={!isDirty || loadingFields || saving}
						onClick={() => { markChanged([...initialSelected]); setSaved(false); }}>
						Cancel
					</button>
					<button type="button" className="workspace-button workspace-button-primary"
						disabled={!isDirty || loadingFields || saving || selected.length > MAX_LEAD_COLUMNS}
						onClick={() => void saveFields()}>
						{saving ? "Saving…" : "Save"}
					</button>
				</div>
				{saved && <p className="workspace-success" role="status"><Check size={16} />Selected fields saved successfully.</p>}
				{/* <p className="workspace-footnote">Preferences are stored in this browser and apply to the Leads table. The LWC saves preferences through Apex; this UI bundle cannot access that Apex method without changing server-side code.</p> */}
			</section>
			</>)}
				</div>
			</div>
			{/* <section className="workspace-card settings-card">
				<div><h2>Salesforce-backed data</h2><p className="workspace-muted">Lead and task records are read and updated through Salesforce UI API using your current permissions.</p></div>
			</section> */}
		</main>
	);
}
