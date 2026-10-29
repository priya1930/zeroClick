import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AlertCircle, Check, LoaderCircle, RefreshCw, Trash2, Upload, StickyNote, Plus } from "lucide-react";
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
import { taskRestRequest, uiApiRequest } from "../api/salesforce";
import { getLeadObjectInfo, getLeadPicklists, isConflictError, updateLead } from "../api/leadRecords";
import PermissionAssignment from "../components/settings/PermissionAssignment";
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
	LastModifiedDate: GraphField<string>;
	LeadScore__c: GraphField<number>;
	Lead_Score__c: GraphField<number>;
};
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
type Lead = {
	id: string;
	name: string;
	company: string;
	email: string;
	phone: string;
	status: string;
	leadSource: string;
	createdDate: string;
	lastModifiedDate: string;
	LeadScore__c: number;
	Lead_Score__c: number;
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
							LastModifiedDate { value }
							LeadScore__c { value }
                            Lead_Score__c { value } 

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
		const data: { uiapi?: { query?: Record<string, Connection<T> | undefined> } } = await executeGraphQL<{
			uiapi?: { query?: Record<string, Connection<T> | undefined> };
		}, { after: string | null }>(query, { after });
		const connection: Connection<T> | undefined = data.uiapi?.query?.[objectName];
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
		lastModifiedDate: fieldValue(record.LastModifiedDate) ?? "",
		LeadScore__c: fieldValue(record.LeadScore__c) ?? 0,
		Lead_Score__c: fieldValue(record.Lead_Score__c) ?? 0,
	};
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
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<main className="workspace-page">
			<header className="workspace-heading">
				<h1>{title}</h1>
				<p>{description}</p>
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
				{importMessage && <p>{importMessage}</p>}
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

			{jobs.length > 0 ? (
				<section className="workspace-card csv-jobs-card">
					{jobsError && <PageError message={jobsError} onRetry={refreshJobs} />}
					<div className="workspace-table-wrap">
						<table className="workspace-table csv-jobs-table">
							<thead>
								<tr>
									<th>Job ID</th>
									<th>Status</th>
									<th>Processed records</th>
									<th>Total records</th>
									<th>Errors</th>
									<th>Created By</th>
									<th>Created Date</th>
									<th>Completed Date</th>
									<th>Progress</th>
								</tr>
							</thead>

							<tbody>
								{jobs.slice(0, 1).map((job) => {
									const progress = job.status === "Completed"
										? 100
										: job.total > 0
											? Math.min(
												100,
												Math.round((job.processed / job.total) * 100)
											)
											: 0;

									return (
										<tr key={job.jobId}>
											<td>{job.jobId}</td>
											<td>{job.status}</td>
											<td>{job.processed}</td>
											<td>{job.total}</td>
											<td>{job.errors}</td>
											<td>{job.createdByName || "—"}</td>
											<td>
												{job.createdDate
													? new Date(job.createdDate).toLocaleString()
													: "—"}
											</td>
											<td>
												{job.completedDate
													? new Date(job.completedDate).toLocaleString()
													: "—"}
											</td>
											<td>
												<Progress
													value={progress}
													label={`${progress}%`}
												/>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				</section>
			) : null}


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
	const [assigneesLoading, setAssigneesLoading] = useState(true);
	const [assigneeError, setAssigneeError] = useState("");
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

	async function saveNote(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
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
			await taskRestRequest("", "PATCH", { taskId: note.id, status: nextStatus });
			setNotes((current) => current.map((item) => item.id === note.id ? { ...item, status: nextStatus } : item));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to update task status.");
		}
	}

	async function deleteNote(note: Note) {
		if (!window.confirm(`Delete "${note.title}"?`)) return;
		try {
			await taskRestRequest(`?taskId=${encodeURIComponent(note.id)}`, "DELETE");
			setNotes((current) => current.filter((item) => item.id !== note.id));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Unable to delete the task.");
		}
	}

	return (
		<WorkspacePage title="Sticky Notes" description="Create and manage task notes, due dates, priorities, and statuses.">
			<form className="workspace-card note-form" onSubmit={(event) => void saveNote(event)}>
				<div className="workspace-section-heading"><div><h2>{editingId ? "Edit note" : "Create a note"}</h2></div><StickyNote size={21} /></div>
				<label>Title<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
				<label>Description<textarea maxLength={500} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
				<div className="workspace-form-row">
					<label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
					<label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}><option>High</option><option>Medium</option><option>Normal</option><option>Low</option></select></label>
					<label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option>Not Started</option><option>In Progress</option><option>Waiting on someone</option><option>Complete</option></select></label>
				</div>

				<label>
					Assign to
					<select
						value={assigneeId}
						onChange={(event) => setAssigneeId(event.target.value)}
						disabled={assigneesLoading || assignees.length === 0}
					>
						<option value="">
							{assigneesLoading
								? "Loading users…"
								: assigneeError
									? "Unable to load users"
									: assignees.length > 0
										? "Current user"
										: "No users available"}
						</option>

						{assignees.map((assignee) => (
							<option key={assignee.id} value={assignee.id}>
								{assignee.name}
								{assignee.title
									? ` · ${assignee.title}`
									: assignee.department
										? ` · ${assignee.department}`
										: ""}
							</option>
						))}
					</select>
				</label>
				{assigneeError && <p className="workspace-muted" role="alert">Unable to load assignees: {assigneeError}</p>}

				<div className="workspace-form-actions">
					{editingId && <button className="workspace-button" type="button" onClick={() => { setEditingId(""); setTitle(""); setDescription(""); setDueDate(""); setAssigneeId(""); }}>Cancel edit</button>}
					<button className="workspace-button workspace-button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle className="workspace-spin" size={16} /> : editingId ? <Check size={16} /> : <Plus size={16} />}{editingId ? "Save changes" : "Create note"}</button>
				</div>
			</form>
			{error && <PageError message={error} onRetry={() => void loadNotes()} />}
			{loading ? <p className="workspace-state" role="status">Loading Salesforce tasks…</p> : (
				<div className="note-grid">
					{notes.map((note) => (
						<article className={`note-card note-priority-${note.priority.toLowerCase()}`} key={note.id}>
							<div className="note-card-top"><span className="note-priority">{note.priority}</span><div className="note-card-actions">

								<button className="workspace-icon-button" type="button" aria-label={`Delete ${note.title}`} onClick={() => void deleteNote(note)}><Trash2 size={16} /></button></div></div>
							<h2>{note.title || "Untitled note"}</h2>
							<p>{note.description || "No description."}</p>
							<div className="note-card-meta">{note.dueDate && <span>Due {note.dueDate}</span>}{note.ownerName && <span>Assigned to {note.ownerName}</span>}<select aria-label={`Status for ${note.title}`} value={note.status} onChange={(event) => void changeStatus(note, event.target.value)}><option>Not Started</option><option>In Progress</option><option>Waiting on someone</option><option>Complete</option></select></div>
						</article>
					))}
					{notes.length === 0 && <div className="workspace-empty"><div className="workspace-empty-icon"><StickyNote size={24} /></div><h2>No tasks yet</h2><p>Create a note to track follow-ups and ideas.</p></div>}
				</div>
			)}
		</WorkspacePage>
	);
}

// const KANBAN_STATUSES = ["New", "Contacted", "Engaged", "Unqualified"];
const KANBAN_STATUSES = ["Open", "Contacted", "Engaged", "Unqualified", "New"];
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

type KanbanNotice = { variant: "success" | "error"; message: string };

export function KanbanPage() {
	const [leads, setLeads] = useState<Lead[]>([]);
	const [search, setSearch] = useState("");
	const [dateFilter, setDateFilter] = useState("All time");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState<KanbanNotice | null>(null);
	// Active Lead Status values for the default record type; null when unknown
	// (Salesforce still validates every update).
	const [activeStatuses, setActiveStatuses] = useState<Set<string> | null>(null);
	const [draggingId, setDraggingId] = useState<string | null>(null);
	const [dragOverStatus, setDragOverStatus] = useState<string | null>(null);
	const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
	const pendingRef = useRef<Set<string>>(new Set());
	const noticeTimer = useRef<number | undefined>(undefined);

	useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

	function showNotice(next: KanbanNotice) {
		window.clearTimeout(noticeTimer.current);
		setNotice(next);
		noticeTimer.current = window.setTimeout(() => setNotice(null), 6000);
	}

	async function loadLeads() {
		setLoading(true);
		setError("");
		try {
			const [records, statuses] = await Promise.all([
				loadConnection<LeadRecord>(LEADS_QUERY, "Lead"),
				getLeadObjectInfo()
					.then((objectInfo) => getLeadPicklists(objectInfo.defaultRecordTypeId))
					.then((picklists) => new Set((picklists.Status?.values ?? []).map(({ value }) => value)))
					.catch(() => null),
			]);
			setLeads(records.map(asLead));
			setActiveStatuses(statuses && statuses.size ? statuses : null);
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

	const draggingLead = draggingId ? leads.find((lead) => lead.id === draggingId) ?? null : null;

	function isAcceptedStatus(status: string) {
		return !activeStatuses || activeStatuses.has(status);
	}

	// Render code passes the pendingIds state; event handlers pass pendingRef.current,
	// which is updated synchronously and blocks a second drop of the same card.
	function canDrop(lead: Lead | null, status: string, pending: Set<string> = pendingIds) {
		return Boolean(lead) && lead!.status !== status && isAcceptedStatus(status) && !pending.has(lead!.id);
	}

	function setPending(leadId: string, pending: boolean) {
		const next = new Set(pendingRef.current);
		if (pending) next.add(leadId);
		else next.delete(leadId);
		pendingRef.current = next;
		setPendingIds(next);
	}

	// Same flow as the LWC leadKanbanBoard.handleDrop, but the card moves
	// immediately and is restored if Salesforce rejects the update.
	async function moveLead(lead: Lead, status: string) {
		if (!canDrop(lead, status, pendingRef.current)) return;
		const previousStatus = lead.status;
		setPending(lead.id, true);
		setLeads((current) => current.map((item) => item.id === lead.id ? { ...item, status } : item));
		try {
			const saved = await updateLead(lead.id, { Status: status }, lead.lastModifiedDate || null);
			const savedStatus = typeof saved.fields.Status === "string" ? saved.fields.Status : status;
			setLeads((current) => current.map((item) => item.id === lead.id
				? { ...item, status: savedStatus, lastModifiedDate: saved.lastModifiedDate ?? item.lastModifiedDate }
				: item));
			showNotice({ variant: "success", message: `${lead.name || "Lead"} moved from ${previousStatus || "no status"} to ${savedStatus}.` });
		} catch (cause) {
			setLeads((current) => current.map((item) => item.id === lead.id && item.status === status
				? { ...item, status: previousStatus }
				: item));
			if (isConflictError(cause)) {
				showNotice({ variant: "error", message: `${lead.name || "This Lead"} was changed in Salesforce by someone else, so it was not moved. The board has been refreshed.` });
				void loadLeads();
			} else {
				showNotice({ variant: "error", message: `Unable to move ${lead.name || "the Lead"} to ${status}: ${cause instanceof Error ? cause.message : "Salesforce rejected the update."}` });
			}
		} finally {
			setPending(lead.id, false);
		}
	}

	function handleDragStart(event: DragEvent<HTMLElement>, lead: Lead) {
		if (pendingRef.current.has(lead.id)) {
			event.preventDefault();
			return;
		}
		event.dataTransfer.setData("text/plain", lead.id);
		event.dataTransfer.effectAllowed = "move";
		setDraggingId(lead.id);
	}

	function handleDragEnd() {
		setDraggingId(null);
		setDragOverStatus(null);
	}

	function handleDragOver(event: DragEvent<HTMLElement>, status: string) {
		if (!canDrop(draggingLead, status, pendingRef.current)) {
			event.dataTransfer.dropEffect = "none";
			return;
		}
		event.preventDefault();
		event.dataTransfer.dropEffect = "move";
		if (dragOverStatus !== status) setDragOverStatus(status);
	}

	function handleDragLeave(event: DragEvent<HTMLElement>, status: string) {
		if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
		if (dragOverStatus === status) setDragOverStatus(null);
	}

	function handleDrop(event: DragEvent<HTMLElement>, status: string) {
		event.preventDefault();
		const id = event.dataTransfer.getData("text/plain") || draggingId;
		const lead = leads.find((item) => item.id === id) ?? null;
		setDraggingId(null);
		setDragOverStatus(null);
		if (!lead || lead.status === status) return;
		if (!isAcceptedStatus(status)) {
			showNotice({ variant: "error", message: `${status} is not an active Lead Status in Salesforce, so Leads cannot be moved there.` });
			return;
		}
		void moveLead(lead, status);
	}

	return (
		<WorkspacePage title="Kanban View" description="Search, filter, and move leads through their Salesforce statuses.">
			<div className="kanban-toolbar">
				<input type="search" aria-label="Search leads" placeholder="Search leads…" value={search} onChange={(event) => setSearch(event.target.value)} />
				<select aria-label="Filter leads by date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>{DATE_FILTERS.map((option) => <option key={option}>{option}</option>)}</select>
				<button className="workspace-icon-button" type="button" aria-label="Refresh leads" title="Refresh leads" disabled={loading || pendingIds.size > 0} onClick={() => void loadLeads()}><RefreshCw size={17} /></button>
			</div>
			{error && <PageError message={error} onRetry={() => void loadLeads()} />}
			{notice && (
				notice.variant === "success"
					? <p className="workspace-success kanban-notice" role="status"><Check size={16} aria-hidden="true" />{notice.message}</p>
					: <div className="workspace-error kanban-notice" role="alert"><AlertCircle size={18} aria-hidden="true" /><p>{notice.message}</p></div>
			)}
			{loading ? <p className="workspace-state" role="status">Loading Salesforce leads…</p> : (
				<div className={`kanban-board${draggingLead ? " is-dragging" : ""}`}>
					{KANBAN_STATUSES.map((status) => {
						const columnLeads = filteredLeads.filter((lead) => lead.status === status);
						const accepted = isAcceptedStatus(status);
						const dropTarget = canDrop(draggingLead, status);
						const columnClass = [
							"kanban-column",
							!accepted ? "is-unavailable" : "",
							dropTarget ? "is-drop-target" : "",
							dropTarget && dragOverStatus === status ? "is-drag-over" : "",
						].filter(Boolean).join(" ");
						return (
							<section
								className={columnClass}
								key={status}
								aria-label={`${status} leads`}
								onDragOver={(event) => handleDragOver(event, status)}
								onDragLeave={(event) => handleDragLeave(event, status)}
								onDrop={(event) => handleDrop(event, status)}
							>
								<div className="kanban-column-heading"><h2>{status}</h2><span>{columnLeads.length}</span></div>
								{!accepted && <p className="kanban-column-hint">Not an active Lead Status — Leads can't be moved here.</p>}
								{columnLeads.map((lead) => {
									const saving = pendingIds.has(lead.id);
									return (
										<div
											className={`kanban-lead-card${saving ? " is-saving" : ""}${draggingId === lead.id ? " is-dragging" : ""}`}
											key={lead.id}
											draggable={!saving}
											aria-busy={saving}
											onDragStart={(event) => handleDragStart(event, lead)}
											onDragEnd={handleDragEnd}
										>
											<a href={`/lightning/r/Lead/${lead.id}/view`} target="_blank" rel="noreferrer" draggable={false}>{lead.name || "Unnamed Lead"}</a>
											<p><b>Company:</b>{lead.company || "No company"}</p>
											{lead.email && <p>	<b>Email: </b>{lead.email}</p>}
											{lead.phone && <p><b>Phone: </b>{lead.phone}</p>}
											{/* {lead.status && <span className="kanban-lead-status">{lead.status}</span>} */}
											{lead.leadSource && <p><b>lead Source: </b>{lead.leadSource}</p>}
											{lead.LeadScore__c !== undefined && <p><b>Lead Score: </b>{lead.LeadScore__c}</p>}
											{saving && <p className="kanban-card-saving" role="status"><LoaderCircle size={13} className="workspace-spin" aria-hidden="true" />Saving to Salesforce…</p>}
										</div>
									);
								})}
								{columnLeads.length === 0 && <p className="kanban-empty">No leads in this stage.</p>}
							</section>
						);
					})}
				</div>
			)}
		</WorkspacePage>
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
		<WorkspacePage title="Settings" description="Configure lead-list columns, workspace preferences, and team permissions.">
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
			<PermissionAssignment />
			{/* <section className="workspace-card settings-card">
				<div><h2>Salesforce-backed data</h2><p className="workspace-muted">Lead and task records are read and updated through Salesforce UI API using your current permissions.</p></div>
			</section> */}
		</WorkspacePage>
	);
}
