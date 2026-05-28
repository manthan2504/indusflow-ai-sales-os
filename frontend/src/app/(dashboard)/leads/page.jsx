"use client";

import { useMemo, useState } from "react";
import { LeadForm } from "@/components/leads/lead-form";
import { LeadKanban } from "@/components/leads/lead-kanban";
import { LeadTable } from "@/components/leads/lead-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useLeads } from "@/hooks/use-leads";
import { toast } from "sonner";

export default function LeadsPage() {
  usePageTitle("Leads | IndusFlow AI Sales OS");
  const [view, setView] = useState("table");
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState("all");
  const [localSearch, setLocalSearch] = useState("");
  const [leadToArchive, setLeadToArchive] = useState(null);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const { items, filters, setFilters, loading, list, create, updateStatus, remove } = useLeads();
  const companyCards = useMemo(() => {
    const map = new Map();
    for (const lead of items) {
      const key = lead.company_id ?? "unassigned";
      const name = lead.company_name?.trim() || "Unassigned Company";
      const current = map.get(key) ?? { id: key, name, count: 0 };
      current.count += 1;
      map.set(key, current);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [items]);
  const visibleLeads = useMemo(() => {
    let next = items;
    if (selectedCompanyId !== "all") {
      next = next.filter((lead) => (lead.company_id ?? "unassigned") === selectedCompanyId);
    }
    if (localSearch.trim()) {
      const q = localSearch.trim().toLowerCase();
      next = next.filter((lead) => `${lead.title ?? ""} ${lead.company_name ?? ""}`.toLowerCase().includes(q));
    }
    if (filters.status) next = next.filter((lead) => lead.status === filters.status);
    if (filters.priority) next = next.filter((lead) => lead.priority === filters.priority);
    return next;
  }, [items, selectedCompanyId, localSearch, filters.status, filters.priority]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="page-kicker">Pipeline</p>
          <h1 className="mt-2 text-[1.75rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">Leads</h1>
          <p className="text-sm text-[var(--text-secondary)]">Track and move opportunities across stages.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className={`btn-secondary px-3 py-2 text-sm ${view === "kanban" ? "border-[var(--primary)] text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setView("kanban")}>Kanban</button>
          <button className={`btn-secondary px-3 py-2 text-sm ${view === "table" ? "border-[var(--primary)] text-[var(--primary)]" : "text-[var(--text-secondary)]"}`} onClick={() => setView("table")}>Table</button>
          <button className="btn-primary px-3 py-2 text-sm font-medium" onClick={() => setOpen(true)}>Add Lead</button>
        </div>
      </div>

      {!loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => setSelectedCompanyId("all")}
            className={`panel cursor-pointer p-4 text-left transition ${selectedCompanyId === "all" ? "border-[rgba(0,201,167,0.26)] ring-1 ring-[rgba(0,201,167,0.22)]" : "hover:border-[rgba(0,201,167,0.16)]"}`}
          >
            <p className="text-base font-bold">All Companies</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Total leads: {items.length}</p>
          </button>
          {companyCards.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedCompanyId(item.id)}
              className={`panel cursor-pointer p-4 text-left transition ${selectedCompanyId === item.id ? "border-[rgba(0,201,167,0.26)] ring-1 ring-[rgba(0,201,167,0.22)]" : "hover:border-[rgba(0,201,167,0.16)]"}`}
            >
              <p className="text-base font-bold">{item.name}</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">Total leads: {item.count}</p>
            </button>
          ))}
        </div>
      ) : null}

      <div className="panel grid grid-cols-1 gap-2 p-4 md:grid-cols-3">
        <input className="input-ui px-3 py-2 text-sm" placeholder="Search lead title" value={localSearch} onChange={(e) => setLocalSearch(e.target.value)} />
        <select className="input-ui px-3 py-2 text-sm" value={filters.status} onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}>
          <option value="">All stages</option>
          <option value="new">New</option>
          <option value="qualified">Qualified</option>
          <option value="proposal_sent">Proposal Sent</option>
          <option value="negotiation">Negotiation</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
        </select>
        <select className="input-ui px-3 py-2 text-sm" value={filters.priority} onChange={(e) => setFilters((p) => ({ ...p, priority: e.target.value }))}>
          <option value="">All priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
      </div>

      {loading ? <TableSkeleton columns={4} /> : null}
      {!loading && !visibleLeads.length ? <div className="panel p-8 text-center"><p className="text-lg font-semibold">No leads found</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Try another company or adjust the filters.</p><button className="btn-primary mt-3 px-3 py-2 text-sm" onClick={() => setOpen(true)}>Add lead</button></div> : null}
      {view === "kanban" ? (
        <LeadKanban
          leads={visibleLeads}
          onMove={async (leadId, stage) => {
            try {
              await updateStatus(leadId, stage);
              await list(filters);
              toast.success(`Lead moved to ${stage.replaceAll("_", " ")}`);
            } catch (err) {
              toast.error(err?.message ?? "Invalid stage transition");
            }
          }}
        />
      ) : (
        <LeadTable
          leads={visibleLeads}
          onArchive={async (lead) => {
            setLeadToArchive(lead);
          }}
          onDelete={async (lead) => {
            setLeadToDelete(lead);
          }}
        />
      )}
      <ConfirmDialog open={Boolean(leadToArchive)} title={`Archive ${leadToArchive?.title}?`} message="This lead will be hidden from active pipeline views, while its history stays available in the database." confirmLabel="Archive lead" onClose={() => setLeadToArchive(null)} onConfirm={async () => { await remove(leadToArchive.id); setLeadToArchive(null); await list(filters); toast.success("Lead archived"); }} />
      <ConfirmDialog open={Boolean(leadToDelete)} title={`Delete ${leadToDelete?.title}?`} message="This permanently deletes the lead. If RFQs are linked, delete will be blocked and you should archive instead." confirmLabel="Delete lead" onClose={() => setLeadToDelete(null)} onConfirm={async () => { try { await remove(leadToDelete.id, { permanent: true }); setLeadToDelete(null); await list(filters); toast.success("Lead deleted"); } catch (err) { toast.error(err?.message ?? "Failed to delete lead"); } }} />

      <LeadForm
        open={open}
        submitting={submitting}
        onClose={() => setOpen(false)}
        onSubmit={async (payload) => {
          setSubmitting(true);
          try {
            await create(payload);
            setOpen(false);
            const hasActiveFilters =
              String(filters.status ?? "") ||
              String(filters.priority ?? "") ||
              String(localSearch ?? "");

            if (hasActiveFilters) {
              const cleared = {
                ...filters,
                status: "",
                priority: ""
              };
              setFilters(cleared);
              setLocalSearch("");
              await list(cleared);
              toast.success("Lead saved");
            } else {
              await list(filters);
              toast.success("Lead saved");
            }
          } catch (err) {
            toast.error(err?.message ?? "Failed to create lead");
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </section>
  );
}
