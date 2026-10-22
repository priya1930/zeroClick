import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AlertCircle, Check, LoaderCircle, RefreshCw, Trash2, Upload } from "lucide-react";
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
import {
	LEAD_COLUMNS,
	FIXED_LEAD_COLUMN_KEYS,
	MAX_LEAD_COLUMNS,
	readLeadColumns,
	saveLeadColumns,
	type LeadColumn,
} from "../api/leadColumns";
import { uiApiRequest } from "../api/salesforce";
import "./WorkspacePages.css";

type GraphField<T> = { value?: T | null } | null;
type Connection<T> = {
	edges: { node: T }[];
	pageInfo: { endCursor: string | null; hasNextPage: boolean };
};
type LeadRecord = {
	Id: string;
	Name: GraphField<string>;
	Company: GraphField<string>;
	Email: GraphField<string>;
	Phone: GraphField<string>;
	Status: GraphField<string>;
	LeadSource: GraphField<string>;
	CreatedDate: GraphField<string>;
};
type TaskApiRecord = {
	Id: string;
	Subject__c?: string | null;
	Description__c?: string | null;
	ActivityDate?: string | null;
	Status?: string | null;
	Priority?: string | null;
	OwnerId?: string | null;
};
type Lead = {
	id: string;
	name: string;
	company: string;
	email: string;
	phone: string;
	status: string;
	leadSource: string;
	createdDate: string;
};
type Note = {
	id: string;
	title: string;
	description: string;
	dueDate: string;
	status: string;
	priority: string;
	ownerId: string;
};
type Assignee = { id: string; name: string; title: string; department: string };
const LEADS_QUERY = `
	query WorkspaceLeads($after: String) {
		uiapi {
			query {
				Lead(first: 200, after: $after) {
					edges {
						node {
							Id
							Name { value }
							Company { value }
							Email { value }
							Phone { value }
							Status { value }
							LeadSource { value }
							CreatedDate { value }
						}
					}
					pageInfo { endCursor hasNextPage }
				}
			}
		}
	}`;

function fieldValue<T>(field: GraphField<T>): T | null {
	return field?.value ?? null;
}

async function loadConnection<T>(query: string, objectName: string): Promise<T[]> {
	const rows: T[] = [];
	let after: string | null = null;

	while (true) {
		const data = await executeGraphQL<{
			uiapi?: { query?: Record<string, Connection<T> | undefined> };
		}, { after: string | null }>(query, { after });
		const connection = data.uiapi?.query?.[objectName];
		if (!connection) {
			throw new Error(`Salesforce returned no ${objectName} query data.`);
		}

		rows.push(...connection.edges.map(({ node }) => node));
		if (!connection.pageInfo.hasNextPage) return rows;
		if (!connection.pageInfo.endCursor) {
			throw new Error(`Salesforce pagination returned no ${objectName} cursor.`);
		}
		after = connection.pageInfo.endCursor;
	}
}

function asLead(record: LeadRecord): Lead {
	return {
		id: record.Id,
		name: fieldValue(record.Name) ?? "",
		company: fieldValue(record.Company) ?? "",
		email: fieldValue(record.Email) ?? "",
		phone: fieldValue(record.Phone) ?? "",
		status: fieldValue(record.Status) ?? "",
		leadSource: fieldValue(record.LeadSource) ?? "",
		createdDate: fieldValue(record.CreatedDate) ?? "",
	};
}

function asNote(record: TaskApiRecord): Note {
	return {
		id: record.Id,
		title: record.Subject__c ?? "",
		description: record.Description__c ?? "",
		dueDate: record.ActivityDate ?? "",
		status: record.Status ?? "Not Started",
		priority: record.Priority ?? "Normal",
		ownerId: record.OwnerId ?? "",
	};
}

function WorkspacePage({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<main className="workspace-page">
			<header className="workspace-heading">
				{/* <p className="workspace-eyebrow">ZeroClick workspace</p> */}
				<h1>{title}</h1>
				{/* <p>{description}</p> */}
			</header>
			{children}
		</main>
	);
}

function PageError({ message, onRetry }: { message: string; onRetry?: () => void }) {
	return (

		<div>
			something went wrong ::
			 {/* {message} */}
		</div>
		// <div className="workspace-error" role="alert">
		// 	<AlertCircle size={20} aria-hidden="true" />
		// 	<div>
		// 		<strong>Unable to complete this request.</strong>
		// 		<p>{message}</p>
		// 		{onRetry && <button type="button" className="workspace-button" onClick={onRetry}>Try again</button>}
		// 	</div>
		// </div>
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
	const [showSample, setShowSample] = useState(false);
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
		setShowSample(false);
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

	if (isLoadingPermission) {
		return <WorkspacePage title="CSV Upload" description="Preview and import lead records from a CSV file.">
			<div className="workspace-state" role="status"><LoaderCircle className="workspace-spin" size={20} /> Checking CSV import access…</div>
		</WorkspacePage>;
	}

	if (canImport === false) {
		return <WorkspacePage title="CSV Upload" description="Preview and import lead records from a CSV file.">
			<div className="csv-no-permission" role="status">
				<strong>You don't have permission to upload lead data. Please contact your manager.</strong>
			</div>
		</WorkspacePage>;
	}

	if (canImport === null) {
		return <WorkspacePage title="CSV Upload" description="Preview and import lead records from a CSV file.">
			<PageError message={permissionError || "Unable to check CSV import access."} onRetry={() => { setIsLoadingPermission(true); void checkPermission(); }} />
		</WorkspacePage>;
	}

	return (
		<WorkspacePage title="CSV Upload" description="Preview and import lead records from a CSV file.">
			<section className="workspace-card">
				<div className="workspace-section-heading">
					<div>
						<h2>Import leads</h2>
						{/* <p className="workspace-muted">Choose a CSV file, review its rows, then import up to 50,000 leads.</p> */}
					</div>
					<Upload size={21} aria-hidden="true" />
				</div>
				{error && <PageError message={error} />}
				{/* {importMessage && <p className="workspace-success" role="status"><Check size={16} />{importMessage}</p>} */}
				{importMessage && <p><Check size={16} />{importMessage}</p>}
				{!fileName && (
					<>
						<label
							className="workspace-file-picker"
							onDragOver={(event) => event.preventDefault()}
							onDrop={(event) => { event.preventDefault(); void selectFile(event.dataTransfer.files[0]); }}
						>
							<span>Choose a CSV file or drag and drop it here</span>
							<input
								ref={fileInput}
								type="file"
								accept=".csv,text/csv"
								disabled={isImporting}
								onChange={(event) => void selectFile(event.currentTarget.files?.[0])}
							/>
						</label>
						<div className="csv-upload-links">
							<button type="button" className="workspace-link-button" onClick={() => setShowSample((current) => !current)}>
								{showSample ? "Hide CSV format" : "CSV format and sample"}
							</button>
							<button type="button" className="workspace-link-button" onClick={downloadSample}>Download sample CSV</button>
						</div>
						{showSample && (
							<div className="csv-sample-panel">
								<strong>Expected CSV headers</strong>
								<p className="workspace-muted">Use Salesforce Lead API field names. FirstName is required by this screen; Company defaults to “Not Provided” when blank.</p>
								<div className="workspace-table-wrap">
									<table className="workspace-table">
										<thead><tr>{["FirstName", "LastName", "Email", "Phone"].map((header) => <th key={header}>{header}</th>)}</tr></thead>
										<tbody>
											<tr><td>John</td><td>Doe</td><td>john@example.com</td><td>9876543210</td></tr>
											<tr><td>Jane</td><td>Doe</td><td>jane@example.com</td><td>9876500000</td></tr>
										</tbody>
									</table>
								</div>
							</div>
						)}
						<p className="workspace-muted">CSV fields may contain commas and escaped double quotes. Embedded line breaks are previewable but unsupported by the existing batch importer.</p>
					</>
				)}
				{fileName && <p className="workspace-selection">{fileName} · {rows.length.toLocaleString()} records</p>}
				{rows.length > 0 && (
					<>
						<div className="workspace-table-wrap">
							<table className="workspace-table">
								<thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}<th>Actions</th></tr></thead>
								<tbody>{rows.slice((displayedPage - 1) * CSV_PREVIEW_PAGE_SIZE, displayedPage * CSV_PREVIEW_PAGE_SIZE).map((row) => (
									<tr key={row.id}>
										{headers.map((header) => <td key={header} className="csv-preview-cell">{String(row[header] ?? "")}</td>)}
										<td className="csv-row-actions">
											<button className="workspace-button" type="button" disabled={isImporting} onClick={() => openEditModal(row)}>Edit</button>
											<button className="workspace-icon-button" type="button" disabled={isImporting} aria-label={`Delete row ${row.id}`} onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}><Trash2 size={16} /></button>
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
						{hasMultilineValues && <p className="csv-warning" role="alert">Embedded line breaks are not supported by the existing Salesforce batch parser. Remove them before importing.</p>}
						<div className="workspace-form-actions">
							<button type="button" className="workspace-button" disabled={isImporting} onClick={clearPreview}>Cancel</button>
							<button type="button" className="workspace-button workspace-button-primary" disabled={isImporting || rows.length === 0 || hasMultilineValues} onClick={() => void importRows()}>
								{isImporting ? <LoaderCircle className="workspace-spin" size={16} /> : <Upload size={16} />}
								Import to Salesforce
							</button>
						</div>
					</>
				)}
			</section>
			{jobs.length ? 
			<section className="workspace-card csv-jobs-card">

				
					<div className="workspace-table-wrap">
						<table className="workspace-table csv-jobs-table">
							<thead><tr><th>Job ID</th><th>Status</th><th>Processed records</th><th>Total records</th><th>Errors</th><th>Created By</th><th>Created Date</th><th>Completed Date</th><th>Progress</th></tr></thead>
							<tbody>{jobs.map((job) => {
								const progress = job.status === "Completed" ? 100
									: job.total > 0 ? Math.min(100, Math.round((job.processed / job.total) * 100))
										: 0;
								return <tr key={job.jobId}>
									<td>{job.jobId}</td><td>{job.status}</td><td>{job.processed}</td><td>{job.total}</td><td>{job.errors}</td>
									<td>{job.createdByName || "—"}</td><td>{job.createdDate ? new Date(job.createdDate).toLocaleString() : "—"}</td>
									<td>{job.completedDate ? new Date(job.completedDate).toLocaleString() : "—"}</td>
									<td><Progress value={progress} label={`${progress}%`} /></td>
								</tr>;
							})}</tbody>
						</table>
					</div> 
				{/* <div className="workspace-section-heading">
					<div><h2>Batch job history</h2><p className="workspace-muted">Recent CSV Lead Batch jobs from Salesforce.</p></div>
					<button type="button" className="workspace-icon-button" aria-label="Refresh batch job history" disabled={isLoadingJobs} onClick={refreshJobs}><RefreshCw size={16} /></button>
				</div>
				{jobsError && <PageError message={jobsError} onRetry={refreshJobs} />}
				{isLoadingJobs && jobs.length === 0 ? (
					<div className="workspace-state" role="status"><LoaderCircle className="workspace-spin" size={18} /> Loading batch job history…</div>
				) : jobs.length ? (
					<div className="workspace-table-wrap">
						<table className="workspace-table csv-jobs-table">
							<thead><tr><th>Job ID</th><th>Status</th><th>Processed records</th><th>Total records</th><th>Errors</th><th>Created By</th><th>Created Date</th><th>Completed Date</th><th>Progress</th></tr></thead>
							<tbody>{jobs.map((job) => {
								const progress = job.status === "Completed" ? 100
									: job.total > 0 ? Math.min(100, Math.round((job.processed / job.total) * 100))
										: 0;
								return <tr key={job.jobId}>
									<td>{job.jobId}</td><td>{job.status}</td><td>{job.processed}</td><td>{job.total}</td><td>{job.errors}</td>
									<td>{job.createdByName || "—"}</td><td>{job.createdDate ? new Date(job.createdDate).toLocaleString() : "—"}</td>
									<td>{job.completedDate ? new Date(job.completedDate).toLocaleString() : "—"}</td>
									<td><Progress value={progress} label={`${progress}%`} /></td>
								</tr>;
							})}</tbody>
						</table>
					</div>
				) : !jobsError ? (
					<div className="workspace-empty csv-jobs-empty"><h2>No CSV import jobs yet</h2><p>Completed and running CSV Lead Batch jobs will appear here.</p></div>
				) : null} */}
			</section>
			: null}
			
			{editingRow && (
				<div className="csv-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingRow(null); }}>
					<section className="csv-edit-modal" role="dialog" aria-modal="true" aria-labelledby="csv-edit-title">
						<header><h2 id="csv-edit-title">Edit preview row {editingRow.id}</h2></header>
						<div className="csv-edit-fields">
							{headers.map((header) => <label key={header}>{header}<textarea rows={2} value={editFields[header] ?? ""} onChange={(event) => setEditFields((current) => ({ ...current, [header]: event.target.value }))} /></label>)}
						</div>
						<footer>
							<button type="button" className="workspace-button" onClick={() => setEditingRow(null)}>Cancel</button>
							<button type="button" className="workspace-button workspace-button-primary" onClick={saveEditedRow}>Save</button>
						</footer>
					</section>
				</div>
			)}
		</WorkspacePage>
	);
}

export function StickyNotesPage() {
	const [notes, setNotes] = useState<Note[]>([]);
	const [assignees, setAssignees] = useState<Assignee[]>([]);
	const [assigneeId, setAssigneeId] = useState("");
	const [editingId, setEditingId] = useState("");
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [dueDate, setDueDate] = useState("");
	const [priority, setPriority] = useState("Medium");
	const [status, setStatus] = useState("Not Started");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	async function loadNotes() {
		setLoading(true);
		setError("");
		try {
			const me = await uiApiRequest<{ id?: string }>("chatter/users/me", "GET");
			if (!me.id || !/^005[A-Za-z0-9]{12,15}$/.test(me.id)) {
				throw new Error("Salesforce did not return a valid current user id.");
			}
			const currentUser = await uiApiRequest<{
				records?: { Profile?: { Name?: string } }[];
			}>(`query?q=${encodeURIComponent(`SELECT Profile.Name FROM User WHERE Id = '${me.id}' LIMIT 1`)}`, "GET");
			const isAdmin = currentUser.records?.[0]?.Profile?.Name === "System Administrator";
			const where = isAdmin ? "" : ` WHERE OwnerId = '${me.id}'`;
			const tasks = await uiApiRequest<{ records?: TaskApiRecord[] }>(
				`query?q=${encodeURIComponent(`SELECT Id, Subject__c, Description__c, ActivityDate, Status, Priority, OwnerId FROM Task${where} ORDER BY CreatedDate DESC LIMIT 100`)}`,
				"GET"
			);
			setNotes((tasks.records ?? []).map(asNote));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to load tasks.");
		} finally {
			setLoading(false);
		}
	}

	async function loadAssignees() {
		try {
			const soql = "SELECT Id, Name, Title, Department FROM User WHERE IsActive = true AND Profile.Name != 'Standard User' ORDER BY Name LIMIT 50";
			const response = await uiApiRequest<{ records?: { Id: string; Name: string; Title?: string; Department?: string }[] }>(
				`query?q=${encodeURIComponent(soql)}`,
				"GET"
			);
			setAssignees((response.records ?? []).map((user) => ({
				id: user.Id,
				name: user.Name,
				title: user.Title ?? "",
				department: user.Department ?? "",
			})));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to load task assignees.");
		}
	}

	useEffect(() => { void loadNotes(); void loadAssignees(); }, []);

	async function saveNote(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		setError("");
		try {
			const fields = {
				Subject__c: title,
				Description__c: description,
				ActivityDate: dueDate || null,
				Status: status,
				Priority: priority,
				...(assigneeId ? { OwnerId: assigneeId } : {}),
			};
			if (editingId) {
				await uiApiRequest(`ui-api/records/${encodeURIComponent(editingId)}`, "PATCH", { fields });
			} else {
				await uiApiRequest("ui-api/records", "POST", { apiName: "Task", fields });
			}
			setTitle("");
			setDescription("");
			setDueDate("");
			setAssigneeId("");
			setEditingId("");
			await loadNotes();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to create the task.");
		} finally {
			setSaving(false);
		}
	}

	function editNote(note: Note) {
		setEditingId(note.id);
		setTitle(note.title);
		setDescription(note.description);
		setDueDate(note.dueDate);
		setStatus(note.status);
		setPriority(note.priority);
		setAssigneeId(note.ownerId);
	}

	async function changeStatus(note: Note, nextStatus: string) {
		setError("");
		try {
			await uiApiRequest(`ui-api/records/${encodeURIComponent(note.id)}`, "PATCH", {
				fields: { Status: nextStatus },
			});
			setNotes((current) => current.map((item) => item.id === note.id ? { ...item, status: nextStatus } : item));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to update task status.");
		}
	}

	async function deleteNote(note: Note) {
		if (!window.confirm(`Delete "${note.title}"?`)) return;
		try {
			await uiApiRequest(`ui-api/records/${encodeURIComponent(note.id)}`, "DELETE");
			setNotes((current) => current.filter((item) => item.id !== note.id));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to delete the task.");
		}
	}

	return (
		<div>sticky notes</div>
		// <WorkspacePage title="Sticky Notes" description="Create and manage task notes, due dates, priorities, and statuses.">
		// 	<form className="workspace-card note-form" onSubmit={(event) => void saveNote(event)}>
		// 		<div className="workspace-section-heading"><div><h2>{editingId ? "Edit note" : "Create a note"}</h2><p className="workspace-muted">Notes are stored as Salesforce Tasks.</p></div><StickyNote size={21} /></div>
		// 		<label>Title<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
		// 		<label>Description<textarea maxLength={500} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
		// 		<div className="workspace-form-row">
		// 			<label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
		// 			<label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}><option>High</option><option>Medium</option><option>Normal</option><option>Low</option></select></label>
		// 			<label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option>Not Started</option><option>In Progress</option><option>Waiting on someone</option><option>Complete</option></select></label>
		// 		</div>
		// 		<label>Assign to<select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}><option value="">Current user</option>{assignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}{assignee.title ? ` · ${assignee.title}` : assignee.department ? ` · ${assignee.department}` : ""}</option>)}</select></label>
		// 		<div className="workspace-form-actions">
		// 			{editingId && <button className="workspace-button" type="button" onClick={() => { setEditingId(""); setTitle(""); setDescription(""); setDueDate(""); setAssigneeId(""); }}>Cancel edit</button>}
		// 			<button className="workspace-button workspace-button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle className="workspace-spin" size={16} /> : editingId ? <Check size={16} /> : <Plus size={16} />}{editingId ? "Save changes" : "Create note"}</button>
		// 		</div>
		// 	</form>
		// 	{error && <PageError message={error} onRetry={() => void loadNotes()} />}
		// 	{loading ? <p className="workspace-state" role="status">Loading Salesforce tasks…</p> : (
		// 		<div className="note-grid">
		// 			{notes.map((note) => (
		// 				<article className={`note-card note-priority-${note.priority.toLowerCase()}`} key={note.id}>
		// 					<div className="note-card-top"><span className="note-priority">{note.priority}</span><div className="note-card-actions"><button className="workspace-icon-button" type="button" aria-label={`Edit ${note.title}`} onClick={() => editNote(note)}><StickyNote size={15} /></button><button className="workspace-icon-button" type="button" aria-label={`Delete ${note.title}`} onClick={() => void deleteNote(note)}><Trash2 size={16} /></button></div></div>
		// 					<h2>{note.title || "Untitled note"}</h2>
		// 					<p>{note.description || "No description."}</p>
		// 					<div className="note-card-meta">{note.dueDate && <span>Due {note.dueDate}</span>}<select aria-label={`Status for ${note.title}`} value={note.status} onChange={(event) => void changeStatus(note, event.target.value)}><option>Not Started</option><option>In Progress</option><option>Waiting on someone</option><option>Complete</option></select></div>
		// 				</article>
		// 			))}
		// 			{notes.length === 0 && <div className="workspace-empty"><div className="workspace-empty-icon"><StickyNote size={24} /></div><h2>No tasks yet</h2><p>Create a note to track follow-ups and ideas.</p></div>}
		// 		</div>
		// 	)}
		// </WorkspacePage>
	);
}

const KANBAN_STATUSES = ["New", "Contacted", "Engaged", "Unqualified"];
const DATE_FILTERS = ["All time", "This week", "Last week", "This month", "Last month", "This year", "Last year"];
function matchesDateFilter(value: string, filter: string): boolean {
	if (filter === "All time" || !value) return true;
	const date = new Date(value);
	const now = new Date();
	const startOfWeek = new Date(now);
	startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7));
	startOfWeek.setHours(0, 0, 0, 0);
	const startOfLastWeek = new Date(startOfWeek);
	startOfLastWeek.setDate(startOfWeek.getDate() - 7);
	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
	const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
	const yearStart = new Date(now.getFullYear(), 0, 1);
	const lastYearStart = new Date(now.getFullYear() - 1, 0, 1);
	switch (filter) {
		case "This week": return date >= startOfWeek;
		case "Last week": return date >= startOfLastWeek && date < startOfWeek;
		case "This month": return date >= monthStart;
		case "Last month": return date >= lastMonthStart && date < monthStart;
		case "This year": return date >= yearStart;
		case "Last year": return date >= lastYearStart && date < yearStart;
		default: return true;
	}
}

export function KanbanPage() {
	const [leads, setLeads] = useState<Lead[]>([]);
	const [search, setSearch] = useState("");
	const [dateFilter, setDateFilter] = useState("All time");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	async function loadLeads() {
		setLoading(true);
		setError("");
		try {
			const records = await loadConnection<LeadRecord>(LEADS_QUERY, "Lead");
			setLeads(records.map(asLead));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to load leads.");
		} finally {
			setLoading(false);
		}
	}

	useEffect(() => { void loadLeads(); }, []);
	const filteredLeads = useMemo(() => leads.filter((lead) => {
		const term = search.trim().toLowerCase();
		return (!term || `${lead.name} ${lead.company}`.toLowerCase().includes(term))
			&& matchesDateFilter(lead.createdDate, dateFilter);
	}), [leads, search, dateFilter]);

	async function moveLead(lead: Lead, status: string) {
		if (lead.status === status) return;
		setError("");
		try {
			await uiApiRequest(`ui-api/records/${encodeURIComponent(lead.id)}`, "PATCH", { fields: { Status: status } });
			setLeads((current) => current.map((item) => item.id === lead.id ? { ...item, status } : item));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to update lead status.");
		}
	}

	function handleDrop(event: DragEvent<HTMLElement>, status: string) {
		event.preventDefault();
		const id = event.dataTransfer.getData("text/plain");
		const lead = leads.find((item) => item.id === id);
		if (lead) void moveLead(lead, status);
	}

	return (

	    <div>Kanban Page</div>
		// <WorkspacePage title="Kanban View" description="Search, filter, and move leads through their Salesforce statuses.">
		// 	<div className="kanban-toolbar">
		// 		<input type="search" aria-label="Search leads" placeholder="Search leads…" value={search} onChange={(event) => setSearch(event.target.value)} />
		// 		<select aria-label="Filter leads by date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>{DATE_FILTERS.map((option) => <option key={option}>{option}</option>)}</select>
		// 		<button className="workspace-icon-button" type="button" aria-label="Refresh leads" onClick={() => void loadLeads()}><RefreshCw size={17} /></button>
		// 	</div>
		// 	{error && <PageError message={error} onRetry={() => void loadLeads()} />}
		// 	{loading ? <p className="workspace-state" role="status">Loading Salesforce leads…</p> : (
		// 		<div className="kanban-board">
		// 			{KANBAN_STATUSES.map((status) => {
		// 				const columnLeads = filteredLeads.filter((lead) => lead.status === status);
		// 				return (
		// 					<section className="kanban-column" key={status} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, status)}>
		// 						<div className="kanban-column-heading"><h2>{status}</h2><span>{columnLeads.length}</span></div>
		// 						{columnLeads.map((lead) => (
		// 							<article className="kanban-lead-card" key={lead.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", lead.id)}>
		// 								<a href={`/lightning/r/Lead/${lead.id}/view`} target="_blank" rel="noreferrer">{lead.name || "Unnamed Lead"}</a>
		// 								<p>{lead.company || "No company"}</p>
		// 								{lead.email && <a href={`mailto:${lead.email}`}>{lead.email}</a>}
		// 								<label>Move to<select aria-label={`Change status for ${lead.name}`} value={lead.status} onChange={(event) => void moveLead(lead, event.target.value)}>{KANBAN_STATUSES.map((option) => <option key={option}>{option}</option>)}</select></label>
		// 							</article>
		// 						))}
		// 						{columnLeads.length === 0 && <p className="kanban-empty">No leads in this stage.</p>}
		// 					</section>
		// 				);
		// 			})}
		// 		</div>
		// 	)}
		// </WorkspacePage>
	);
}

export function IntegrationsPage() {
	return (
         <div>
			integrations page
		 </div>
		// <WorkspacePage title="Integrations" description="Manage external CRM connections for your ZeroClick workspace.">
		// 	<section className="workspace-card integration-limitation">
		// 		<div className="integration-mark" aria-hidden="true">↗</div>
		// 		<div>
		// 			<h2>Integration setup is managed by Salesforce</h2>
		// 			<p className="workspace-muted">Provider availability, OAuth redirect URLs, connection status, and disconnect actions are served by the existing Apex integration handlers. Those Apex actions are not callable from this UI-bundle runtime, so no connection status is shown or changed here.</p>
		// 			<p className="workspace-muted">Use the Salesforce LWC integration page for connection management. This bundle does not store provider secrets or simulate a successful connection.</p>
		// 		</div>
		// 	</section>
		// </WorkspacePage>
	);
}

type ProfileData = {
	id: string;
	name: string;
	title: string;
	department: string;
	email: string;
	country: string;
	manager: string;
	managerTitle: string;
	designation: string;
	employeeId: string;
	address: string;
	linkedIn: string;
	workHours: string;
	team: { id: string; name: string; title: string; department: string }[];
};

export function ProfilePage() {
	const [profile, setProfile] = useState<ProfileData | null>(null);
	const [activeTab, setActiveTab] = useState<"overview" | "contact" | "organisation">("overview");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	async function loadProfile() {
		setLoading(true);
		setError("");
		try {
			const me = await uiApiRequest<{ id?: string }>("chatter/users/me", "GET");
			if (!me.id) throw new Error("Salesforce did not return the current user id.");
			const record = await uiApiRequest<{ fields?: Record<string, { value?: unknown }> }>(
				`ui-api/records/${encodeURIComponent(me.id)}?fields=${encodeURIComponent("User.Name,User.Title,User.Department,User.Email,User.Country,User.ManagerId,User.LinkedIn__c,User.Designation__c,User.UserId__c,User.Startworkinghours__c,User.Endingworkinghours__c")}`,
				"GET"
			);
			const fields = record.fields ?? {};
			const value = (name: string) => String(fields[name]?.value ?? "");
			const managerId = value("ManagerId");
			let manager = "";
			let managerTitle = "";
			let team: ProfileData["team"] = [];
			if (managerId) {
				const managerRecord = await uiApiRequest<{ fields?: Record<string, { value?: unknown }> }>(
					`ui-api/records/${encodeURIComponent(managerId)}?fields=${encodeURIComponent("User.Name,User.Title")}`,
					"GET"
				);
				manager = String(managerRecord.fields?.Name?.value ?? "");
				managerTitle = String(managerRecord.fields?.Title?.value ?? "");
				const query = `SELECT Id, Name, Title, Department FROM User WHERE ManagerId = '${managerId}' AND IsActive = true ORDER BY Name LIMIT 50`;
				const teamResponse = await uiApiRequest<{
					records?: { Id: string; Name: string; Title?: string; Department?: string }[];
				}>(`query?q=${encodeURIComponent(query)}`, "GET");
				team = (teamResponse.records ?? []).map((member) => ({
					id: member.Id,
					name: member.Name,
					title: member.Title ?? "",
					department: member.Department ?? "",
				}));
			}
			setProfile({
				id: me.id,
				name: value("Name"),
				title: value("Title"),
				department: value("Department"),
				email: value("Email"),
				country: value("Country"),
				manager,
				managerTitle,
				designation: value("Designation__c"),
				employeeId: value("UserId__c"),
				address: "",
				linkedIn: value("LinkedIn__c"),
				workHours: [value("Startworkinghours__c"), value("Endingworkinghours__c")].filter(Boolean).join(" – "),
				team,
			});
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to load the current user profile.");
		} finally {
			setLoading(false);
		}
	}

	useEffect(() => { void loadProfile(); }, []);
	return (
		<div>
			profile page
		</div>
		// <WorkspacePage title="Profile" description="Your Salesforce agent profile and contact information.">
		// 	{error && <PageError message={error} onRetry={() => void loadProfile()} />}
		// 	{loading ? <p className="workspace-state" role="status">Loading your profile…</p> : profile && (
		// 		<>
		// 			<section className="workspace-card profile-card">
		// 				<div className="profile-avatar" aria-hidden="true">{profile.name.slice(0, 1).toUpperCase() || "U"}</div>
		// 				<div><h2>{profile.name || "Salesforce user"}</h2><p className="workspace-muted">{profile.title || "Workspace member"}{profile.department ? ` · ${profile.department}` : ""}</p></div>
		// 				<a className="workspace-button" href={`/lightning/r/User/${profile.id}/view`} target="_blank" rel="noreferrer">Salesforce profile</a>
		// 			</section>
		// 			<nav className="profile-tabs" aria-label="Profile sections">
		// 				{([
		// 					["overview", "Profile Summary"],
		// 					["contact", "Contact Details"],
		// 					["organisation", "Organisation"],
		// 				] as const).map(([tab, label]) => (
		// 					<button key={tab} type="button" className={activeTab === tab ? "is-active" : ""} aria-current={activeTab === tab ? "page" : undefined} onClick={() => setActiveTab(tab)}>{label}</button>
		// 				))}
		// 			</nav>
		// 			<section className="workspace-card profile-tab-content">
		// 				{activeTab === "overview" && (
		// 					<>
		// 						<h2>Profile summary</h2>
		// 						<dl className="profile-details">
		// 							{profile.employeeId && <div><dt>Employee ID</dt><dd>{profile.employeeId}</dd></div>}
		// 							{profile.designation && <div><dt>Designation</dt><dd>{profile.designation}</dd></div>}
		// 							{profile.title && <div><dt>Job title</dt><dd>{profile.title}</dd></div>}
		// 							{profile.department && <div><dt>Department</dt><dd>{profile.department}</dd></div>}
		// 							{profile.manager && <div><dt>Manager</dt><dd>{profile.manager}{profile.managerTitle ? ` · ${profile.managerTitle}` : ""}</dd></div>}
		// 							{profile.workHours && <div><dt>Work hours</dt><dd>{profile.workHours}</dd></div>}
		// 						</dl>
		// 					</>
		// 				)}
		// 				{activeTab === "contact" && (
		// 					<>
		// 						<h2>Contact details</h2>
		// 						<dl className="profile-details">
		// 							{profile.email && <div><dt>Email</dt><dd><a href={`mailto:${profile.email}`}>{profile.email}</a></dd></div>}
		// 							{profile.country && <div><dt>Work location</dt><dd>{profile.country}</dd></div>}
		// 							{profile.address && <div><dt>Business address</dt><dd>{profile.address}</dd></div>}
		// 							{profile.linkedIn && <div><dt>LinkedIn</dt><dd><a href={profile.linkedIn} target="_blank" rel="noreferrer">{profile.linkedIn}</a></dd></div>}
		// 						</dl>
		// 					</>
		// 				)}
		// 				{activeTab === "organisation" && (
		// 					<>
		// 						<h2>Organisation</h2>
		// 						{profile.manager && <div className="organization-manager"><strong>{profile.manager}</strong><span>{profile.managerTitle || "Manager"}</span></div>}
		// 						<div className="organization-team">
		// 							{profile.team.map((member) => <div className="organization-member" key={member.id}><strong>{member.name}</strong><span>{member.title || member.department || "Team member"}</span></div>)}
		// 							{profile.team.length === 0 && <p className="workspace-muted">{profile.manager ? "No direct reports were returned for your manager." : "No manager or team information is available."}</p>}
		// 						</div>
		// 					</>
		// 				)}
		// 			</section>
		// 		</>
		// 	)}
		// </WorkspacePage>
	);
}

export function SettingsPage() {
	const [availableFields, setAvailableFields] = useState<LeadColumn[]>(LEAD_COLUMNS);
	const [selected, setSelected] = useState<LeadColumn[]>(() => readLeadColumns(LEAD_COLUMNS));
	const [initialSelected, setInitialSelected] = useState<LeadColumn[]>(() => readLeadColumns(LEAD_COLUMNS));
	const [loadingFields, setLoadingFields] = useState(true);
	const [draggedField, setDraggedField] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState(false);

	useEffect(() => {
		let cancelled = false;
		async function loadFields() {
			try {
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
				const combinedFields = [...new Map(
					[...LEAD_COLUMNS, ...fields].map((field) => [field.apiName, field])
				).values()];
				if (cancelled) return;
				const savedFields = readLeadColumns(combinedFields);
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

	function saveFields() {
		setError("");
		try {
			saveLeadColumns(selected);
			setInitialSelected(selected);
			setSaved(true);
		} catch (cause) {
			setSaved(false);
			setError(cause instanceof Error ? cause.message : "Unable to save lead table preferences.");
		}
	}

	return (
		<WorkspacePage title="Settings" description="Configure lead-list columns and workspace preferences.">
			{error && <PageError message={error} />}
			<section className="workspace-card field-settings">
				<div className="workspace-section-heading">
					<div>
						<h2>Lead Fieldset Builder</h2>
						<p className="workspace-muted">Drag fields to choose and order the columns shown in the Leads table. Name and Company are fixed; select up to {MAX_LEAD_COLUMNS} fields.</p>
					</div>
				</div>
				{loadingFields ? (
					<div className="workspace-state" role="status">Loading available Lead fields…</div>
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
						disabled={!isDirty || loadingFields}
						onClick={() => { markChanged([...initialSelected]); setSaved(false); }}>
						Cancel
					</button>
					<button type="button" className="workspace-button workspace-button-primary"
						disabled={!isDirty || loadingFields || selected.length > MAX_LEAD_COLUMNS}
						onClick={saveFields}>
						Save
					</button>
				</div>
				{saved && <p className="workspace-success" role="status"><Check size={16} />Saved.</p>}
				{saved && <p>Saved.</p>}
				{/* <p className="workspace-footnote">Preferences are stored in this browser and apply to the Leads table. The LWC saves preferences through Apex; this UI bundle cannot access that Apex method without changing server-side code.</p> */}
			</section>
			{/* <section className="workspace-card settings-card">
				<div><h2>Salesforce-backed data</h2><p className="workspace-muted">Lead and task records are read and updated through Salesforce UI API using your current permissions.</p></div>
			</section> */}
		</WorkspacePage>
	);
}
