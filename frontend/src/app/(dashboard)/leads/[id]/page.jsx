"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";
import { useAuth } from "@/contexts/auth-context";
import { PriorityBadge } from "@/components/common/priority-badge";
import { StatusBadge } from "@/components/common/status-badge";
import { PhoneWithWhatsApp } from "@/components/common/phone-with-whatsapp";
import { ActivityTimeline } from "@/components/common/activity-timeline";
import { StageSelector } from "@/components/leads/stage-selector";
import { StageHistoryTimeline } from "@/components/leads/stage-history-timeline";
import { NoteInput } from "@/components/notes/note-input";
import { NoteList } from "@/components/notes/note-list";
import { PinnedNote } from "@/components/notes/pinned-note";
import { FollowupList } from "@/components/followups/followup-list";
import { FollowupQuickAdd } from "@/components/followups/followup-quick-add";
import { NextActionBanner } from "@/components/followups/next-action-banner";
import { RFQCard } from "@/components/rfqs/RFQCard";
import { RFQForm } from "@/components/rfqs/RFQForm";
import { useNotes } from "@/hooks/use-notes";
import { useFollowups } from "@/hooks/use-followups";
import { useRFQs } from "@/hooks/use-rfqs";
import { useDocuments } from "@/hooks/use-documents";
import { DocumentUpload } from "@/components/documents/DocumentUpload";
import { DocumentList } from "@/components/documents/DocumentList";
import { useAICopilot } from "@/hooks/use-ai-copilot";
import { DealHealthBadge } from "@/components/leads/deal-health-badge";
import { AICopilotPanel } from "@/components/leads/ai-copilot-panel";
import { LeadRelationshipGraph } from "@/components/leads/lead-relationship-graph";
import { ErrorBoundary } from "@/components/errors/error-boundary";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPageSkeleton, NoteListSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { toast } from "sonner";

export default function LeadDetailPage({ params }) {
  const routeParams = use(params);
  const entityId = routeParams?.id;
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialTab = ["overview", "graph", "notes", "timeline", "followups", "rfqs", "documents", "ai"].includes(searchParams.get("tab")) ? searchParams.get("tab") : "overview";
  const [lead, setLead] = useState(null);
  const [history, setHistory] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [showDelete, setShowDelete] = useState(false);
  const [followupToDelete, setFollowupToDelete] = useState(null);
  const [followups, setFollowups] = useState([]);
  const [rfqs, setRfqs] = useState([]);
  const [rfqOpen, setRfqOpen] = useState(false);
  const [rfqForm, setRfqForm] = useState({ title: "", received_date: new Date().toISOString().slice(0, 10) });
  const notes = useNotes(entityId);
  const followupApi = useFollowups();
  const rfqApi = useRFQs();
  const documentsApi = useDocuments("lead", entityId);
  const quickAddRef = useRef(null);
  const ai = useAICopilot({ leadId: entityId, autoLoadHealth: true });

  const load = useCallback(async () => {
    const token = getStoredToken();
    const [leadData, historyData, timelineData] = await Promise.all([apiJson(`/api/leads/${entityId}`, { token }), apiJson(`/api/leads/${entityId}/history`, { token }), apiJson(`/api/leads/${entityId}/timeline`, { token })]);
    setLead(leadData);
    setHistory(historyData);
    setTimeline(timelineData);
    setLoading(false);
  }, [entityId]);

  const loadFollowups = useCallback(async () => {
    setFollowups(await followupApi.fetchByLead(entityId) ?? []);
  }, [entityId, followupApi.fetchByLead]);

  const loadRfqs = useCallback(async () => {
    setRfqs(await rfqApi.fetchByLead(entityId) ?? []);
  }, [entityId, rfqApi.fetchByLead]);

  useEffect(() => {
    void load();
    void notes.fetchNotes();
    void loadFollowups();
    void loadRfqs();
    void documentsApi.list();
  }, [documentsApi.list, entityId, load, loadFollowups, loadRfqs, notes.fetchNotes]);

  useRefreshOnReturn(async () => {
    if (!entityId) return;
    await Promise.all([load(), notes.fetchNotes(), loadFollowups(), loadRfqs(), documentsApi.list()]);
  }, { enabled: Boolean(entityId) });

  usePageTitle(lead ? `${lead.title} - Leads | IndusFlow AI Sales OS` : "Lead Detail | IndusFlow AI Sales OS");

  const pinnedNote = useMemo(() => notes.items.find((item) => item.is_pinned), [notes.items]);
  const followupCounts = useMemo(
    () => ({
      active: followups.filter((item) => ["pending", "overdue"].includes(item.effective_status)).length,
      overdue: followups.filter((item) => item.effective_status === "overdue").length
    }),
    [followups]
  );
  const valueSourceLabel = useMemo(() => {
    if (lead?.estimated_value_source === "accepted_quotation") return `Based on accepted quote ${lead.estimated_value_source_ref ?? ""}`.trim();
    if (lead?.estimated_value_source === "purchase_order") return "Confirmed PO value.";
    return "Estimated.";
  }, [lead]);
  const createdOnLabel = useMemo(() => {
    if (!lead?.created_at) return "-";
    const date = new Date(lead.created_at);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }, [lead?.created_at]);
  const contextSignals = useMemo(() => ({
    latestNoteAt: notes.items[0]?.created_at ?? null,
    latestFollowupAt: followups[0]?.updated_at ?? followups[0]?.created_at ?? null,
    latestQuotationAt: rfqs[0]?.updated_at ?? null
  }), [notes.items, followups, rfqs]);

  if (loading) return <DetailPageSkeleton />;
  if (!lead) return <p className="text-sm text-[var(--critical)]">Lead not found.</p>;

  return (
    <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-8">
        <div className="panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="min-w-0 flex-1 break-words text-xl font-semibold">{lead.title}</h1>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-sm text-[var(--critical)] sm:w-auto"
              onClick={async () => {
                setShowDelete(true);
              }}
            >
              Archive Lead
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={lead.status} />
            <PriorityBadge priority={lead.priority} />
            <DealHealthBadge leadId={entityId} ai={ai} />
          </div>
          <div className="horizontal-scroll-indicator mt-5 flex gap-2 border-b border-[var(--border)] pb-2 whitespace-nowrap">
            <button className={`px-3 py-1 text-sm ${activeTab === "overview" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("overview")}>Overview</button>
            <button className={`px-3 py-1 text-sm ${activeTab === "graph" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("graph")}>Related Activity</button>
            <button className={`px-3 py-1 text-sm ${activeTab === "notes" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("notes")}>Notes ({notes.items.length})</button>
            <button className={`px-3 py-1 text-sm ${activeTab === "timeline" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("timeline")}>Timeline</button>
            <button className={`px-3 py-1 text-sm ${activeTab === "followups" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("followups")}>Follow-ups ({followupCounts.active} / {followupCounts.overdue} overdue)</button>
            <button className={`px-3 py-1 text-sm ${activeTab === "rfqs" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("rfqs")}>RFQs ({rfqs.length})</button>
            <button className={`px-3 py-1 text-sm ${activeTab === "documents" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("documents")}>Documents ({documentsApi.items.length})</button>
            <button className={`px-3 py-1 text-sm xl:hidden ${activeTab === "ai" ? "text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setActiveTab("ai")}>AI Copilot</button>
          </div>

          {activeTab === "overview" ? (
            <>
              <div className="mt-4 grid grid-cols-1 gap-3 text-sm text-[var(--text-secondary)] md:grid-cols-2">
                <p>Company: {lead.company_name ?? "-"}</p><p>Contact: {lead.company_contact_name ?? lead.contact_name ?? "-"}</p><p>Phone: <PhoneWithWhatsApp phone={lead.company_contact_phone ?? lead.contact_phone} /></p><p>Deal value: {lead.estimated_value ?? "-"}<br /><span className="text-xs text-[var(--text-secondary)]">{valueSourceLabel}</span></p><p>Created On: {createdOnLabel}</p>
              </div>
              <div className="mt-4">
                <StageSelector
                  currentStage={lead.status}
                  disabled={updating}
                  onSelect={async (nextStage) => {
                    setUpdating(true);
                    try {
                      await apiJson(`/api/leads/${lead.id}/status`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify({ status: nextStage }) });
                      await load();
                    } finally {
                      setUpdating(false);
                    }
                  }}
                />
              </div>
            </>
          ) : null}
          {activeTab === "graph" ? <LeadRelationshipGraph lead={lead} notes={notes.items} followups={followups} rfqs={rfqs} documents={documentsApi.items} timeline={timeline} /> : null}

          {activeTab === "notes" ? <div className="mt-4 space-y-4"><NoteInput leadId={entityId} companyId={lead.company_id} onSave={async (payload) => { await notes.create(payload, user); await load(); }} />{notes.loading ? <NoteListSkeleton /> : null}{!notes.loading && !notes.items.length ? <div className="panel p-5 text-sm"><p className="font-semibold">No notes yet for this lead</p><p className="text-[var(--text-secondary)]">Add a call summary, WhatsApp thread, or RFQ details to keep track of your conversations</p></div> : null}{pinnedNote ? <PinnedNote note={pinnedNote} onUnpin={notes.pin} /> : null}<NoteList notes={notes.items} user={user} onUpdate={notes.update} onDelete={async (id) => { await notes.remove(id); await load(); }} onPin={notes.pin} onSummarise={notes.summarise} /></div> : null}
          {activeTab === "timeline" ? <div className="mt-4"><ActivityTimeline items={timeline} emptyText="No activity recorded for this lead yet." /></div> : null}
          {activeTab === "followups" ? <div className="mt-4 space-y-3"><NextActionBanner leadId={entityId} followups={followups} onAddClick={() => quickAddRef.current?.focus()} /><FollowupQuickAdd companyId={lead.company_id} onFocusRef={quickAddRef} onCreate={async (payload) => { const saved = await followupApi.create(entityId, { ...payload, contact_id: payload.contact_id || null }); setFollowups((prev) => [...prev, saved]); toast.success("Follow-up scheduled"); }} />{!followups.length ? <div className="panel p-5 text-sm"><p className="font-semibold">No follow-ups scheduled</p><p className="text-[var(--text-secondary)]">Every active deal needs a next action - schedule one now to keep momentum</p></div> : null}<FollowupList items={followups} onCancel={async (item) => { const updated = await followupApi.cancel(item.id); setFollowups((prev) => prev.map((row) => row.id === item.id ? updated : row)); }} onDelete={async (item) => { setFollowupToDelete(item); }} onComplete={async (item, payload) => { const completed = await followupApi.complete(item.id, { outcome: payload.outcome }); let nextList = followups.map((row) => row.id === item.id ? completed : row); if (payload?.scheduleNext && payload?.next?.due_date) { const nextSaved = await followupApi.create(entityId, { title: payload.next.title?.trim() || `Follow-up: ${item.title}`, type: payload.next.type ?? item.type ?? "call", due_date: payload.next.due_date, priority: payload.next.priority ?? "medium", contact_id: item.contact_id ?? null }); nextList = [...nextList, nextSaved]; } setFollowups(nextList); }} /></div> : null}
          {activeTab === "rfqs" ? <div className="mt-4 space-y-3"><button className="btn-primary px-3 py-2 text-sm" onClick={() => setRfqOpen(true)}>Add RFQ</button>{!rfqs.length ? <div className="panel p-5 text-sm"><p className="font-semibold">No RFQs yet</p><p className="text-[var(--text-secondary)]">When a customer sends a request for quotation, log it here to track your response</p></div> : null}<div className="space-y-2">{rfqs.map((rfq) => <RFQCard key={rfq.id} rfq={rfq} />)}</div><RFQForm open={rfqOpen} form={rfqForm} setForm={setRfqForm} companyId={lead.company_id} onClose={() => setRfqOpen(false)} onSubmit={async (payload) => { await rfqApi.create(entityId, payload); setRfqOpen(false); setRfqForm({ title: "", received_date: new Date().toISOString().slice(0, 10), contact_id: null }); await loadRfqs(); await load(); }} /></div> : null}
          {activeTab === "documents" ? <div className="mt-4 space-y-3"><DocumentUpload disabled={documentsApi.loading} blocked={documentsApi.items.length >= 20} onUpload={documentsApi.upload} />{!documentsApi.items.length ? <div className="panel p-5 text-sm"><p className="font-semibold">No documents attached</p><p className="text-[var(--text-secondary)]">Upload RFQ specs, drawings, certificates, or any supporting files here</p></div> : null}{documentsApi.items.length >= 15 ? <p className="text-xs text-yellow-500">Warning: This entity already has {documentsApi.items.length} documents.</p> : null}<DocumentList items={documentsApi.items} currentUserId={user?.id} currentUserRole={user?.role} onDownload={documentsApi.download} onDelete={documentsApi.remove} /></div> : null}
          {activeTab === "ai" ? <div className="mt-4 xl:hidden"><ErrorBoundary><AICopilotPanel leadId={entityId} ai={ai} contextSignals={contextSignals} /></ErrorBoundary></div> : null}
        </div>
        {activeTab === "overview" ? <StageHistoryTimeline history={history} /> : null}
      </div>
      <ConfirmDialog open={showDelete} title={`Archive ${lead.title}?`} message="This lead will be hidden from active pipeline views, while its history stays available in the database." confirmLabel="Archive lead" onClose={() => setShowDelete(false)} onConfirm={async () => { await apiJson(`/api/leads/${lead.id}`, { method: "DELETE", token: getStoredToken() }); toast.success("Lead archived"); router.push("/leads"); }} />
      <ConfirmDialog open={Boolean(followupToDelete)} title={`Delete follow-up${followupToDelete?.title ? `: ${followupToDelete.title}` : ""}?`} message="This follow-up will be permanently deleted and cannot be recovered." confirmLabel="Delete follow-up" onClose={() => setFollowupToDelete(null)} onConfirm={async () => { if (!followupToDelete) return; await followupApi.remove(followupToDelete.id); setFollowups((prev) => prev.filter((row) => row.id !== followupToDelete.id)); setFollowupToDelete(null); toast.success("Follow-up deleted"); }} />
      <div className="hidden xl:block xl:col-span-4"><ErrorBoundary><AICopilotPanel leadId={entityId} ai={ai} contextSignals={contextSignals} /></ErrorBoundary></div>
    </section>
  );
}

