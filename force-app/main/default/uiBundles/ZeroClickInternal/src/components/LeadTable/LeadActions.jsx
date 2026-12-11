import { useEffect, useRef, useState } from "react";
import {
  ArrowRightLeft,
  ChevronDown,
  Download,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { leadActionRequest } from "../../api/salesforce";
import { loadLeadAccess } from "../../api/queryClient";
import LeadRecordForm, { prefetchLeadForm } from "./LeadRecordForm";
import { useAnimatedClose } from "../../hooks/useAnimatedClose";

const EMPTY_ACCESS = { canCreate: false, canEdit: false, canDelete: false };
// Grace period before the menu closes after the cursor leaves it.
const MENU_LEAVE_DELAY_MS = 300;
// Short hover intent before the menu opens, so passing over the button does not flash it open.
const MENU_HOVER_OPEN_DELAY_MS = 120;

// Hover-to-open only for a real mouse; touch screens keep tap-to-open.
function canHover() {
  return typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function downloadCsv(columns, rows, fileName) {
  const content = [
    columns.map(({ label }) => csvCell(label)).join(","),
    ...rows.map((row) =>
      columns.map(({ key }) => csvCell(row[key])).join(",")
    ),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return content;
}

function ActionItem({ icon: Icon, children, danger = false, ...props }) {
  return (
    <button
      type="button"
      className={`lead-action-item${danger ? " is-danger" : ""}`}
      {...props}
    >
      <Icon size={15} aria-hidden="true" />
      {children}
    </button>
  );
}

function LeadConversionDialog({ leadId, onClose, onConverted, notify }) {
  const [lead, setLead] = useState(null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [accountOption, setAccountOption] = useState("");
  const [contactOption, setContactOption] = useState("");
  const [createOpportunity, setCreateOpportunity] = useState(false);
  const [opportunityName, setOpportunityName] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState("");
  const [contactId, setContactId] = useState("");
  const [contacts, setContacts] = useState([]);
  const [convertedAccountId, setConvertedAccountId] = useState("");
  const [closing, requestClose] = useAnimatedClose(onClose);

  useEffect(() => {
    let active = true;
    leadActionRequest(`summary/${encodeURIComponent(leadId)}`, "GET")
      .then((result) => {
        if (active) setLead(result);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load Lead details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leadId]);

  useEffect(() => {
    if (accountOption !== "existing" || accountSearch.trim().length < 2) {
      setAccounts([]);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      leadActionRequest(`accounts?q=${encodeURIComponent(accountSearch.trim())}`, "GET")
        .then((result) => {
          if (active) setAccounts(result);
        })
        .catch((cause) => {
          if (active) setError(cause instanceof Error ? cause.message : "Unable to search Accounts.");
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [accountOption, accountSearch]);

  useEffect(() => {
    if (accountOption !== "existing" || !accountId) {
      setContacts([]);
      return undefined;
    }

    let active = true;
    leadActionRequest(`contacts/${encodeURIComponent(accountId)}`, "GET")
      .then((result) => {
        if (active) setContacts(result);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load Contacts.");
      });
    return () => {
      active = false;
    };
  }, [accountId, accountOption]);

  async function convert() {
    setSaving(true);
    setError("");
    try {
      const result = await leadActionRequest("convert", "POST", {
        leadId,
        accountOption,
        contactOption,
        existingAccountId: accountOption === "existing" ? accountId : null,
        existingContactId: contactOption === "existing" ? contactId : null,
        createOpportunity,
        opportunityName,
      });
      setConvertedAccountId(result.accountId);
      setStep(4);
      notify("Lead converted successfully.", "success");
      onConverted(result.accountId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lead conversion failed.");
    } finally {
      setSaving(false);
    }
  }

  function next() {
    if (step === 1) {
      if (!accountOption || !contactOption) {
        setError("Select an Account option and a Contact option to continue.");
        return;
      }
      if (accountOption === "existing" && !accountId) {
        setError("Select an existing Account to continue.");
        return;
      }
      if (contactOption === "existing" && !contactId) {
        setError("Select an existing Contact to continue.");
        return;
      }
    }
    setError("");
    if (step === 3) {
      convert();
    } else {
      setStep((current) => current + 1);
    }
  }

  const titles = ["Lead details", "Account and Contact", "Lead qualification", "Review", "Converted"];

  return (
    <div className={`lead-action-backdrop${closing ? " is-closing" : ""}`} role="presentation">
      <section
        className="lead-action-dialog lead-conversion-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-conversion-title"
      >
        <header className="lead-action-dialog-header">
          <div>
            <h2 id="lead-conversion-title">Lead Conversion</h2>
            <p>Step {step + 1} of 5: {titles[step]}</p>
          </div>
          <button type="button" className="lead-action-close" onClick={requestClose} aria-label="Close conversion dialog" disabled={saving}>
            <X size={18} />
          </button>
        </header>

        <div className="lead-action-dialog-body">
          {loading && <p role="status">Loading Lead details...</p>}
          {!loading && !lead && !error && <p role="alert">Lead details were not returned.</p>}

          {lead && step === 0 && (
            <div className="lead-conversion-card">
              <p><strong>Name:</strong> {lead.Name || "—"}</p>
              <p><strong>Email:</strong> {lead.Email || "—"}</p>
              <p><strong>Company:</strong> {lead.Company || "—"}</p>
            </div>
          )}

          {lead && step === 1 && (
            <>
              <fieldset className="lead-conversion-card">
                <legend>Account</legend>
                <label className="lead-radio-option">
                  <input type="radio" name="lead-account-option" checked={accountOption === "new"} onChange={() => { setAccountOption("new"); setAccountId(""); }} />
                  Create New Account
                </label>
                <label className="lead-radio-option">
                  <input type="radio" name="lead-account-option" checked={accountOption === "existing"} onChange={() => setAccountOption("existing")} />
                  Use Existing Account
                </label>
                {accountOption === "existing" && (
                  <div className="lead-account-picker">
                    <label htmlFor="lead-account-search">Search Accounts</label>
                    <input id="lead-account-search" value={accountSearch} onChange={(event) => { setAccountSearch(event.target.value); setAccountId(""); setContactId(""); }} placeholder="Enter at least 2 characters" />
                    {accounts.length > 0 && (
                      <select aria-label="Matching Accounts" value={accountId} onChange={(event) => { setAccountId(event.target.value); setContactId(""); }}>
                        <option value="">Select an Account</option>
                        {accounts.map((account) => <option key={account.Id} value={account.Id}>{account.Name}</option>)}
                      </select>
                    )}
                  </div>
                )}
              </fieldset>

              <fieldset className="lead-conversion-card">
                <legend>Contact</legend>
                <label className="lead-radio-option">
                  <input type="radio" name="lead-contact-option" checked={contactOption === "new"} onChange={() => { setContactOption("new"); setContactId(""); }} />
                  Create New Contact
                </label>
                <label className="lead-radio-option">
                  <input type="radio" name="lead-contact-option" checked={contactOption === "existing"} onChange={() => setContactOption("existing")} />
                  Use Existing Contact
                </label>
                {contactOption === "existing" && (
                  <select aria-label="Select Contact" value={contactId} onChange={(event) => setContactId(event.target.value)} disabled={!accountId || contacts.length === 0}>
                    <option value="">{!accountId ? "Select an Account first" : "Select a Contact"}</option>
                    {contacts.map((contact) => <option key={contact.Id} value={contact.Id}>{contact.Name}</option>)}
                  </select>
                )}
              </fieldset>

              <fieldset className="lead-conversion-card">
                <legend>Opportunity</legend>
                <label className="lead-radio-option">
                  <input type="checkbox" checked={createOpportunity} onChange={(event) => setCreateOpportunity(event.target.checked)} />
                  Create Opportunity
                </label>
                {createOpportunity && (
                  <label className="lead-field-label">
                    Opportunity Name
                    <input value={opportunityName} onChange={(event) => setOpportunityName(event.target.value)} />
                  </label>
                )}
              </fieldset>
            </>
          )}

          {lead && step === 2 && (
            <div className="lead-conversion-card">
              <h3>Lead Qualification</h3>
              <p><strong>Lead Status:</strong> {lead.Status || "—"}</p>
              <p><strong>Lead Owner:</strong> {lead.Owner?.Name || "—"}</p>
              <p><strong>Conversion Reason:</strong> {lead.Conversion_Reason__c || "—"}</p>
              <h3>Technology Interest</h3>
              <p><strong>Product Interest:</strong> {lead.ProductInterest__c || "—"}</p>
              <p><strong>Technology:</strong> {lead.Technology__c || "—"}</p>
              <p><strong>Annual Revenue:</strong> {lead.AnnualRevenue ?? "—"}</p>
            </div>
          )}

          {lead && step === 3 && (
            <div className="lead-conversion-card">
              <h3>Review &amp; Confirm</h3>
              <p><strong>Account:</strong> {accountOption === "new" ? lead.Company : accounts.find((item) => item.Id === accountId)?.Name || "—"}</p>
              <p><strong>Contact:</strong> {contactOption === "new" ? lead.Name : contacts.find((item) => item.Id === contactId)?.Name || "—"}</p>
              {createOpportunity && <p><strong>Opportunity:</strong> {opportunityName || "Salesforce default name"}</p>}
            </div>
          )}

          {lead && step === 4 && (
            <div className="lead-conversion-card">
              <h3>Lead Converted Successfully</h3>
              <p>The Lead has been converted.</p>
            </div>
          )}

          {error && <p className="lead-action-error" role="alert">{error}</p>}
        </div>

        <footer className="lead-action-dialog-footer">
          {step > 0 && step < 4 && (
            <button type="button" className="lead-action-secondary" onClick={() => { setError(""); setStep((current) => current - 1); }} disabled={saving}>
              Back
            </button>
          )}
          {step < 4 ? (
            <button type="button" className="lead-action-primary" onClick={next} disabled={loading || !lead || saving}>
              {saving ? <LoaderCircle size={16} className="lead-action-spinner" /> : null}
              {saving ? "Converting..." : step === 3 ? "Convert Lead" : "Next"}
            </button>
          ) : (
            <>
              {convertedAccountId && <a className="lead-action-primary" href={`/lightning/r/Account/${encodeURIComponent(convertedAccountId)}/view`} target="_blank" rel="noreferrer">Open Account</a>}
              <button type="button" className="lead-action-secondary" onClick={requestClose}>Close</button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}


const SUCCESS_NOTICE_MS = 2000;
const ERROR_NOTICE_MS = 6000;

export default function LeadActions({
  columns,
  filteredLeads,
  selectedIds,
  onClearSelection,
  onRefresh,
  onLeadSaved,
}) {
  const [access, setAccess] = useState(EMPTY_ACCESS);
  const [accessError, setAccessError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [convertingLeadId, setConvertingLeadId] = useState("");
  const selectedRows = filteredLeads.filter((lead) => selectedIds.includes(lead.Id));
  // null = closed, "" = Create New Lead, a Lead Id = Edit that Lead
  const [recordFormId, setRecordFormId] = useState(null);
  const menuRef = useRef(null);
  const menuLeaveTimer = useRef(null);
  const menuHoverTimer = useRef(null);
  // True while the menu is open only because the pointer is over it (a click then keeps it open).
  const menuOpenedByHover = useRef(false);
  // Blocks a second delete/export while one is already running.
  const busyRef = useRef(false);
  const [menuClosing, requestMenuClose] = useAnimatedClose(() => setMenuOpen(false));
  const [dialogClosing, requestDialogClose] = useAnimatedClose(() => setDialog(""));
  const noticeTimer = useRef(null);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  useEffect(() => {
    let active = true;
    loadLeadAccess()
      .then((result) => {
        if (active) {
          setAccess(result);
          setAccessError("");
        }
      })
      .catch((cause) => {
        if (active) setAccessError(cause instanceof Error ? cause.message : "Unable to check action permissions.");
      });
    return () => {
      active = false;
    };
  }, []);

  // Success messages only confirm what is already on screen, so they go away quickly; errors stay
  // long enough to read. Each new message restarts the timer, so an older message's timer can no
  // longer hide a newer message early.
  function notify(message, variant = "error") {
    window.clearTimeout(noticeTimer.current);
    setNotice({ message, variant });
    noticeTimer.current = window.setTimeout(
      () => setNotice(null),
      variant === "success" ? SUCCESS_NOTICE_MS : ERROR_NOTICE_MS
    );
  }

  // Picking an action closes the menu at once (a dialog usually opens next);
  // dismissing it (outside click, Escape, mouse leave) plays the exit animation.
  function closeMenu() {
    window.clearTimeout(menuLeaveTimer.current);
    window.clearTimeout(menuHoverTimer.current);
    setMenuOpen(false);
  }

  function dismissMenu() {
    window.clearTimeout(menuLeaveTimer.current);
    window.clearTimeout(menuHoverTimer.current);
    if (menuOpen) requestMenuClose();
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    function handlePointerDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) dismissMenu();
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        dismissMenu();
        menuRef.current?.querySelector(".lead-actions-trigger")?.focus();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen && access.canCreate) prefetchLeadForm();
  }, [menuOpen, access.canCreate]);

  useEffect(() => () => {
    window.clearTimeout(menuLeaveTimer.current);
    window.clearTimeout(menuHoverTimer.current);
  }, []);

  function closeDialog() {
    if (!busy) requestDialogClose();
  }

  // Escape closes the confirmation dialogs (not while a request is running).
  useEffect(() => {
    if (!dialog) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") closeDialog();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [dialog, busy]);
  function openCreate() {
    closeMenu();
    onClearSelection();
    setRecordFormId("");
  }

  function openEdit() {
    closeMenu();
    if (!selectedIds.length) {
      notify("Please select at least one record to edit.");
      return;
    }
    if (selectedIds.length > 1) {
      notify("Please select only one record. Multiple records cannot be edited at the same time.");
      return;
    }
    setRecordFormId(selectedIds[0]);
  }

  function handleRecordSaved(leadId) {
    onClearSelection();
    if (onLeadSaved) void onLeadSaved(leadId);
    else onRefresh();
  }





  async function deleteSelected() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await leadActionRequest("delete", "POST", { ids: selectedIds });
      requestDialogClose();
      onClearSelection();
      onRefresh();
      notify("Selected records deleted successfully.", "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Unable to delete selected Leads.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function exportRows(rows, fileName) {
    if (busyRef.current) return;
    if (!rows.length) {
      setDialog("");
      notify("No records are available to export.", "error");
      return;
    }

    let csvContent;
    try {
      csvContent = downloadCsv(columns, rows, fileName);
    } catch (cause) {
      setDialog("");
      notify(cause instanceof Error ? cause.message : "Unable to download the CSV export.");
      return;
    }

    busyRef.current = true;
    setBusy(true);
    try {
      await leadActionRequest("export", "POST", { fileName, csvContent });
      notify(`Exported ${rows.length} Lead${rows.length === 1 ? "" : "s"} and emailed the CSV to you.`, "success");
    } catch (cause) {
      notify(
        `CSV downloaded, but the email could not be sent: ${cause instanceof Error ? cause.message : "Please try again."}`,
        "error"
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
      requestDialogClose();
    }
  }

  function startExport() {
    closeMenu();
    setDialog("export");
  }

  function exportAll() {
    setDialog("export-all");
  }

  function handleConverted() {
    onClearSelection();
    onRefresh();
  }

  async function startConversion() {
    closeMenu();
    if (!selectedIds.length) {
      notify("Please select a Lead to convert.");
      return;
    }
    if (selectedIds.length > 1) {
      notify("Please select only one Lead to convert at a time.");
      return;
    }
    setConvertingLeadId(selectedIds[0]);
  }

  return (
    <>
      <div
        className="lead-actions"
        ref={menuRef}
        onMouseEnter={() => {
          window.clearTimeout(menuLeaveTimer.current);
          if (menuOpen || !canHover()) return;
          window.clearTimeout(menuHoverTimer.current);
          menuHoverTimer.current = window.setTimeout(() => {
            menuOpenedByHover.current = true;
            setMenuOpen(true);
          }, MENU_HOVER_OPEN_DELAY_MS);
        }}
        onMouseLeave={() => {
          window.clearTimeout(menuHoverTimer.current);
          if (!menuOpen) return;
          window.clearTimeout(menuLeaveTimer.current);
          menuLeaveTimer.current = window.setTimeout(dismissMenu, MENU_LEAVE_DELAY_MS);
        }}
        onBlur={(event) => {
          if (menuOpen && !event.currentTarget.contains(event.relatedTarget)) dismissMenu();
        }}
      >
        <button
          type="button"
          className={`lead-actions-trigger${menuOpen && !menuClosing ? " is-open" : ""}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen && !menuClosing}
          onClick={() => {
            window.clearTimeout(menuHoverTimer.current);
            // A menu the pointer just opened stays open on click instead of toggling shut.
            if (menuOpen && menuOpenedByHover.current && !menuClosing) {
              menuOpenedByHover.current = false;
              return;
            }
            menuOpenedByHover.current = false;
            if (menuOpen) dismissMenu();
            else setMenuOpen(true);
          }}
        >
          Actions
          <ChevronDown className="lead-actions-chevron" size={15} aria-hidden="true" />
        </button>
        {menuOpen && (
          <div className={`lead-actions-menu${menuClosing ? " is-closing" : ""}`} role="menu">
            {access.canCreate && <ActionItem icon={Plus} role="menuitem" onClick={openCreate}>Create New Lead</ActionItem>}
            {access.canEdit && <ActionItem icon={Pencil} role="menuitem" onClick={openEdit}>Edit</ActionItem>}
            {access.canDelete && <ActionItem icon={Trash2} role="menuitem" danger onClick={() => { closeMenu(); if (!selectedIds.length) notify("No records selected."); else setDialog("delete"); }}>Delete</ActionItem>}
            <div className="lead-actions-divider" />
            <ActionItem icon={Download} role="menuitem" onClick={startExport}>Export CSV</ActionItem>
            <ActionItem icon={ArrowRightLeft} role="menuitem" onClick={startConversion}>Convert Lead</ActionItem>
          </div>
        )}
      </div>

      {accessError && <p className="lead-action-permission-error" role="status">Create, edit, and delete permissions could not be loaded: {accessError}</p>}
      {notice && <p className={`lead-action-notice is-${notice.variant}`} role={notice.variant === "error" ? "alert" : "status"}>{notice.message}</p>}

      {dialog && (
        <div
          className={`lead-action-backdrop${dialogClosing ? " is-closing" : ""}`}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <section
            className={`lead-action-dialog lead-confirm-dialog${dialog === "delete" ? " is-danger" : ""}`}
            role={dialog === "delete" ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby="lead-action-dialog-title"
            aria-describedby="lead-action-dialog-description"
            aria-busy={busy}
          >
            <header className="lead-action-dialog-header">
              <div className="lead-confirm-heading">
                {dialog === "delete" ? (
                  <span className="lead-confirm-icon is-danger" aria-hidden="true"><TriangleAlert size={18} /></span>
                ) : (
                  <span className="lead-confirm-icon" aria-hidden="true"><Download size={18} /></span>
                )}
                <h2 id="lead-action-dialog-title">
                  {dialog === "delete" ? "Confirm Delete" : dialog === "export" ? "Export Confirmation" : "Confirm Export All"}
                </h2>
              </div>
              <button type="button" className="lead-action-close" onClick={closeDialog} aria-label="Close dialog" disabled={busy}>
                <X size={18} />
              </button>
            </header>
            <div className="lead-action-dialog-body" id="lead-action-dialog-description">
              {dialog === "delete" && <p>Are you sure you want to delete <strong>{selectedIds.length}</strong> selected record(s)?</p>}
              {dialog === "export" && <p>{selectedIds.length ? `Do you want to export the ${selectedIds.length} selected record(s)?` : "Do you want to export all records matching the current search and filters?"}</p>}
              {dialog === "export-all" && <p>Are you sure you want to export <strong>{filteredLeads.length}</strong> matching record(s)?</p>}
              {busy && <p className="lead-action-status" role="status">{dialog === "delete" ? "Deleting selected Leads..." : "Sending the CSV to your email..."}</p>}
            </div>
            <footer className="lead-action-dialog-footer">
              {/* Focus starts on Cancel so a stray Enter never confirms a delete. */}
              <button type="button" className="lead-action-secondary" onClick={closeDialog} disabled={busy} autoFocus>Cancel</button>
              {dialog === "delete" && (
                <button type="button" className="lead-action-danger" onClick={deleteSelected} disabled={busy}>
                  {busy ? <LoaderCircle size={15} className="lead-action-spinner" aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}
                  {busy ? "Deleting..." : "Yes, Delete"}
                </button>
              )}
              {dialog === "export" && (
                selectedIds.length
                  ? <button type="button" className="lead-action-primary" onClick={() => exportRows(selectedRows, "Selected_Leads.csv")} disabled={busy}>{busy && <LoaderCircle size={15} className="lead-action-spinner" aria-hidden="true" />}{busy ? "Exporting..." : "Export Selected"}</button>
                  : <button type="button" className="lead-action-primary" onClick={exportAll} disabled={busy}>Export All</button>
              )}
              {dialog === "export-all" && <button type="button" className="lead-action-primary" onClick={() => exportRows(filteredLeads, "LeadData.csv")} disabled={busy}>{busy && <LoaderCircle size={15} className="lead-action-spinner" aria-hidden="true" />}{busy ? "Exporting..." : "Yes, Export"}</button>}
            </footer>
          </section>
        </div>
      )}

      {recordFormId !== null && (
        <LeadRecordForm
          recordId={recordFormId || undefined}
          onClose={() => setRecordFormId(null)}
          onSaved={handleRecordSaved}
          notify={notify}
        />
      )}

      {convertingLeadId && (
        <LeadConversionDialog
          leadId={convertingLeadId}
          onClose={() => setConvertingLeadId("")}
          onConverted={handleConverted}
          notify={notify}
        />
      )}

      {selectedIds.length > 0 && (
        <span className="lead-actions-selection-count" aria-live="polite">
          {selectedIds.length} selected
        </span>
      )}
    </>
  );
}
