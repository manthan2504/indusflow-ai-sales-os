"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";
import { useAuth } from "@/contexts/auth-context";
import { StatusBadge } from "@/components/common/status-badge";
import { ActivityTimeline } from "@/components/common/activity-timeline";
import { NoteCard } from "@/components/notes/note-card";
import { useDocuments } from "@/hooks/use-documents";
import { useCompanyContacts } from "@/hooks/use-company-contacts";
import { DocumentUpload } from "@/components/documents/DocumentUpload";
import { DocumentList } from "@/components/documents/DocumentList";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPageSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { toast } from "sonner";

const initialContactForm = {
  name: "",
  designation: "",
  department: "",
  email: "",
  phone: "",
  alternate_phone: "",
  notes: ""
};

export default function CompanyDetailPage({ params }) {
  const routeParams = use(params);
  const entityId = routeParams?.id;
  const { user } = useAuth();
  const [company, setCompany] = useState(null);
  const [leads, setLeads] = useState([]);
  const [notes, setNotes] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [author, setAuthor] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeTab, setActiveTab] = useState("leads");
  const [openEditor, setOpenEditor] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [contactForm, setContactForm] = useState(initialContactForm);
  const [contactErrors, setContactErrors] = useState({});
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const documentsApi = useDocuments("company", entityId);
  const contactsApi = useCompanyContacts();
  usePageTitle(company ? `${company.company_name} - Companies | IndusFlow AI Sales OS` : "Company Detail | IndusFlow AI Sales OS");

  const loadContacts = async () => {
    const data = await contactsApi.list(entityId);
    setContacts(data ?? []);
  };

  const loadPage = useCallback(async () => {
    const token = getStoredToken();
    const [companyData, leadsData, notesData, timelineData] = await Promise.all([
      apiJson(`/api/companies/${entityId}`, { token }),
      apiJson(`/api/companies/${entityId}/leads`, { token }),
      apiJson(`/api/companies/${entityId}/notes`, { token }),
      apiJson(`/api/companies/${entityId}/timeline`, { token })
    ]);
    setCompany(companyData);
    setLeads(leadsData);
    setNotes(notesData);
    setTimeline(timelineData);
    setLoading(false);
  }, [entityId]);

  useEffect(() => {
    if (!entityId) return;
    void loadPage();
    void loadContacts();
    void documentsApi.list();
  }, [documentsApi.list, entityId, loadPage]);

  useRefreshOnReturn(async () => {
    if (!entityId) return;
    await Promise.all([loadPage(), loadContacts(), documentsApi.list()]);
  }, { enabled: Boolean(entityId) });

  const authors = useMemo(() => {
    const all = new Set(notes.map((n) => n.created_by_name).filter(Boolean));
    return Array.from(all);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (author !== "all" && n.created_by_name !== author) return false;
      if (fromDate && new Date(n.created_at) < new Date(fromDate)) return false;
      if (toDate && new Date(n.created_at) > new Date(`${toDate}T23:59:59`)) return false;
      return true;
    });
  }, [notes, author, fromDate, toDate]);

  const primaryContact = useMemo(() => contacts.find((item) => item.is_primary && item.is_active) ?? null, [contacts]);

  if (loading) return <DetailPageSkeleton />;
  if (!company) return <p className="text-sm text-[var(--critical)]">Company not found.</p>;

  return (
    <section className="space-y-4">
      <div className="panel p-6">
        <h1 className="text-xl font-semibold">{company.company_name}</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{company.industry ?? "-"} • {company.company_type ?? "-"} • {company.city ?? "-"}</p>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Primary contact: {primaryContact ? `${primaryContact.name} (${primaryContact.designation ?? "No designation"})` : "Not set"}
        </p>
        <div className="mt-4 flex gap-2 border-b border-[var(--border)] pb-2">
          <button className={`px-3 py-1 text-sm ${activeTab === "leads" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("leads")}>Leads ({leads.length})</button>
          <button className={`px-3 py-1 text-sm ${activeTab === "contacts" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("contacts")}>Contacts ({contacts.length})</button>
          <button className={`px-3 py-1 text-sm ${activeTab === "timeline" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("timeline")}>Timeline</button>
          <button className={`px-3 py-1 text-sm ${activeTab === "notes" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("notes")}>Recent Notes ({notes.length})</button>
          <button className={`px-3 py-1 text-sm ${activeTab === "documents" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("documents")}>Documents ({documentsApi.items.length})</button>
        </div>
      </div>

      {activeTab === "leads" ? <div className="panel p-6"><h2 className="text-lg font-semibold">Leads</h2><div className="mt-4 space-y-2">{leads.map((lead) => <div key={lead.id} className="panel flex items-center justify-between rounded-lg bg-[var(--background)] p-3"><div><p className="font-medium">{lead.title}</p><p className="text-xs text-[var(--text-secondary)]">{lead.owner_name ?? "-"}</p></div><StatusBadge status={lead.status} /></div>)}{!leads.length ? <p className="text-sm text-[var(--text-secondary)]">No leads for this company.</p> : null}</div></div> : null}

      {activeTab === "contacts" ? (
        <div className="panel p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Contact Persons</h2>
            <button className="btn-primary px-3 py-2 text-sm" onClick={() => { setEditingContact(null); setContactForm(initialContactForm); setContactErrors({}); setOpenEditor(true); }}>Add Contact</button>
          </div>
          {!contacts.length ? <p className="mt-4 text-sm text-[var(--text-secondary)]">No contact persons added yet.</p> : null}
          <div className="mt-4 space-y-2">
            {contacts.map((contact) => (
              <div key={contact.id} className="panel rounded-lg bg-[var(--background)] p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{contact.name}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{contact.designation ?? "-"} • {contact.department ?? "-"}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {contact.is_primary ? <span className="rounded-full bg-[var(--primary)]/15 px-2 py-1 text-xs text-[var(--primary)]">Primary</span> : null}
                    <span className={`rounded-full px-2 py-1 text-xs ${contact.is_active ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-500/15 text-slate-300"}`}>{contact.is_active ? "Active" : "Inactive"}</span>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">{contact.email} • {contact.phone ?? "No phone"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn-secondary px-2 py-1 text-xs" onClick={() => { setEditingContact(contact); setContactForm({ name: contact.name ?? "", designation: contact.designation ?? "", department: contact.department ?? "", email: contact.email ?? "", phone: contact.phone ?? "", alternate_phone: contact.alternate_phone ?? "", notes: contact.notes ?? "" }); setContactErrors({}); setOpenEditor(true); }}>Edit</button>
                  {!contact.is_primary && contact.is_active ? <button className="btn-secondary px-2 py-1 text-xs" onClick={async () => { await contactsApi.setPrimary(entityId, contact.id); toast.success("Primary contact updated"); await loadContacts(); }}>Set Primary</button> : null}
                  {contact.is_active ? <button className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={() => setDeactivateTarget(contact)}>Deactivate</button> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {activeTab === "notes" ? <div className="panel p-6"><h2 className="text-lg font-semibold">Recent Notes</h2><div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3"><select className="input-ui p-2 text-sm" value={author} onChange={(e) => setAuthor(e.target.value)}><option value="all">All authors</option>{authors.map((name) => <option key={name} value={name}>{name}</option>)}</select><input type="date" className="input-ui p-2 text-sm" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /><input type="date" className="input-ui p-2 text-sm" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div><div className="mt-4 space-y-2">{filteredNotes.map((note) => <NoteCard key={note.id} note={note} simplified leadLink={<Link href={`/leads/${note.lead_id}`} className="text-[var(--primary)]">{note.lead_title}</Link>} />)}{!filteredNotes.length ? <p className="text-sm text-[var(--text-secondary)]">No notes found.</p> : null}</div></div> : null}

      {activeTab === "timeline" ? <div className="panel p-6"><h2 className="text-lg font-semibold">Activity Timeline</h2><div className="mt-4"><ActivityTimeline items={timeline} emptyText="No activity recorded for this company yet." /></div></div> : null}

      {activeTab === "documents" ? <div className="space-y-3"><DocumentUpload disabled={documentsApi.loading} blocked={documentsApi.items.length >= 20} onUpload={documentsApi.upload} />{!documentsApi.items.length ? <div className="panel p-5 text-sm"><p className="font-semibold">No documents attached</p><p className="text-[var(--text-secondary)]">Upload RFQ specs, drawings, certificates, or any supporting files here</p></div> : null}{documentsApi.items.length >= 15 ? <p className="text-xs text-yellow-500">Warning: This entity already has {documentsApi.items.length} documents.</p> : null}<DocumentList items={documentsApi.items} currentUserId={user?.id} currentUserRole={user?.role} onDownload={documentsApi.download} onDelete={documentsApi.remove} /></div> : null}

      {openEditor ? (
        <div className="fixed inset-0 z-50 bg-black/40 p-4">
          <div className="panel mx-auto max-w-xl p-5">
            <h3 className="text-lg font-semibold">{editingContact ? "Edit Contact" : "Add Contact"}</h3>
            <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
              <input className={`input-ui px-3 py-2 text-sm ${contactErrors.name ? "input-error" : ""}`} placeholder="Name *" value={contactForm.name} onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))} />
              <input className="input-ui px-3 py-2 text-sm" placeholder="Designation" value={contactForm.designation} onChange={(e) => setContactForm((p) => ({ ...p, designation: e.target.value }))} />
              <input className="input-ui px-3 py-2 text-sm" placeholder="Department" value={contactForm.department} onChange={(e) => setContactForm((p) => ({ ...p, department: e.target.value }))} />
              <input className={`input-ui px-3 py-2 text-sm ${contactErrors.email ? "input-error" : ""}`} placeholder="Email *" value={contactForm.email} onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))} />
              <input className="input-ui px-3 py-2 text-sm" placeholder="Phone" value={contactForm.phone} onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))} />
              <input className="input-ui px-3 py-2 text-sm" placeholder="Alternate Phone" value={contactForm.alternate_phone} onChange={(e) => setContactForm((p) => ({ ...p, alternate_phone: e.target.value }))} />
              <textarea className="input-ui min-h-20 px-3 py-2 text-sm md:col-span-2" placeholder="Notes" value={contactForm.notes} onChange={(e) => setContactForm((p) => ({ ...p, notes: e.target.value }))} />
            </div>
            {contactErrors.name ? <p className="mt-2 text-xs text-[var(--critical)]">{contactErrors.name}</p> : null}
            {contactErrors.email ? <p className="mt-1 text-xs text-[var(--critical)]">{contactErrors.email}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn-secondary px-3 py-2 text-sm" onClick={() => setOpenEditor(false)}>Cancel</button>
              <button className="btn-primary px-3 py-2 text-sm" disabled={contactsApi.loading} onClick={async () => {
                const nextErrors = {
                  name: contactForm.name.trim() ? "" : "Name is required",
                  email: contactForm.email.trim() ? "" : "Email is required"
                };
                setContactErrors(nextErrors);
                if (nextErrors.name || nextErrors.email) return;
                try {
                  if (editingContact) {
                    await contactsApi.update(entityId, editingContact.id, contactForm);
                    toast.success("Contact updated");
                  } else {
                    await contactsApi.create(entityId, contactForm);
                    toast.success("Contact created");
                  }
                  setOpenEditor(false);
                  await loadContacts();
                } catch (err) {
                  toast.error(err?.message ?? "Failed to save contact");
                }
              }}>{contactsApi.loading ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title={`Deactivate ${deactivateTarget?.name}?`}
        message="This contact will be marked inactive and hidden from active selection lists."
        confirmLabel="Deactivate"
        onClose={() => setDeactivateTarget(null)}
        onConfirm={async () => {
          await contactsApi.deactivate(entityId, deactivateTarget.id);
          setDeactivateTarget(null);
          toast.success("Contact deactivated");
          await loadContacts();
        }}
      />
    </section>
  );
}

