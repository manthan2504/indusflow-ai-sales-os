"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useSearchParams } from "next/navigation";
import { FollowupCard } from "@/components/followups/followup-card";
import { useFollowups } from "@/hooks/use-followups";
import { FOLLOWUP_PRIORITIES, FOLLOWUP_TYPES, getPriorityWeight } from "@/components/followups/followup-utils";
import { useLeads } from "@/hooks/use-leads";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { toast } from "sonner";

function weekRange(offsetWeeks = 0) {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day + 6) % 7) + offsetWeeks * 7);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    from: monday.toISOString().slice(0, 10),
    to: sunday.toISOString().slice(0, 10)
  };
}

export default function FollowupsPage() {
  usePageTitle("Follow-ups | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const api = useFollowups();
  const { items: leads } = useLeads({ limit: 200 });
  const key = `encon_followups_filters_${user?.id ?? "anonymous"}`;
  const defaultFilters = { statusQuick: "all", priority: [], search: "", type: "all" };
  const [items, setItems] = useState([]);
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedCompany, setSelectedCompany] = useState("all");
  const [showSearchList, setShowSearchList] = useState(false);
  const [createForm, setCreateForm] = useState({
    lead_id: "",
    title: "",
    type: "call",
    due_date: "",
    priority: "medium"
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const quick = searchParams.get("quick");
    if (quick === "today" || quick === "overdue") {
      setFilters((prev) => ({ ...prev, statusQuick: quick }));
    }
  }, [searchParams]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(key);
    if (raw) setFilters((prev) => ({ ...prev, ...JSON.parse(raw) }));
  }, [key]);

  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(key, JSON.stringify(filters));
  }, [filters, key]);

  const loadFollowups = useCallback(async (activeFilters) => {
    const query = {};
    if (activeFilters.statusQuick === "overdue") query.status = "overdue";
    if (activeFilters.statusQuick === "today") {
      const today = new Date().toISOString().slice(0, 10);
      query.due_date_from = today;
      query.due_date_to = today;
    }
    if (activeFilters.statusQuick === "this_week") {
      const range = weekRange(0);
      query.due_date_from = range.from;
      query.due_date_to = range.to;
    }
    if (activeFilters.statusQuick === "next_week") {
      const range = weekRange(1);
      query.due_date_from = range.from;
      query.due_date_to = range.to;
    }
    const rows = await api.fetchGlobal(query);
    setItems(rows ?? []);
  }, [api.fetchGlobal]);

  useEffect(() => {
    void loadFollowups(filters);
  }, [filters.statusQuick, loadFollowups]);

  useRefreshOnReturn(() => loadFollowups(filters));

  const baseVisible = useMemo(() => {
    let list = items.filter((item) => ["pending", "overdue"].includes(item.effective_status));
    if (filters.type !== "all") list = list.filter((item) => item.type === filters.type);
    if (filters.priority.length) list = list.filter((item) => filters.priority.includes(item.priority));
    if (filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((item) => String(item.title).toLowerCase().includes(q) || String(item.company_name ?? "").toLowerCase().includes(q));
    }
    return list.sort((a, b) => {
      const aOver = a.effective_status === "overdue" ? 1 : 0;
      const bOver = b.effective_status === "overdue" ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      if (a.due_date !== b.due_date) return String(a.due_date).localeCompare(String(b.due_date));
      return getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
    });
  }, [filters.priority, filters.search, filters.type, items]);

  const companyCards = useMemo(() => {
    const counts = new Map();
    for (const row of baseVisible) {
      const keyName = row.company_name?.trim() ? row.company_name : "Unassigned Company";
      counts.set(keyName, (counts.get(keyName) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [baseVisible]);

  const searchSuggestions = useMemo(() => {
    const values = new Set();
    for (const row of items) {
      if (row.company_name?.trim()) values.add(row.company_name.trim());
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [items]);
  const filteredSearchSuggestions = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    if (!q) return [];
    return searchSuggestions.filter((name) => name.toLowerCase().includes(q)).slice(0, 8);
  }, [filters.search, searchSuggestions]);

  const visible = useMemo(() => {
    if (selectedCompany === "all") return baseVisible;
    return baseVisible.filter((row) => (row.company_name?.trim() ? row.company_name : "Unassigned Company") === selectedCompany);
  }, [baseVisible, selectedCompany]);

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Follow-ups</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Track next actions by company with a cleaner global board.</p>
      </div>

      <div className="panel grid grid-cols-1 gap-2 p-3 md:grid-cols-6">
        <select className="input-ui px-2 py-2 text-sm" value={createForm.lead_id} onChange={(e) => setCreateForm((prev) => ({ ...prev, lead_id: e.target.value }))}>
          <option value="">Select lead</option>
          {leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.title}</option>)}
        </select>
        <input className="input-ui px-2 py-2 text-sm" placeholder="Follow-up title" value={createForm.title} onChange={(e) => setCreateForm((prev) => ({ ...prev, title: e.target.value }))} />
        <select className="input-ui px-2 py-2 text-sm" value={createForm.type} onChange={(e) => setCreateForm((prev) => ({ ...prev, type: e.target.value }))}>
          {FOLLOWUP_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
        </select>
        <input type="date" className="input-ui px-2 py-2 text-sm" value={createForm.due_date} onChange={(e) => setCreateForm((prev) => ({ ...prev, due_date: e.target.value }))} />
        <select className="input-ui px-2 py-2 text-sm" value={createForm.priority} onChange={(e) => setCreateForm((prev) => ({ ...prev, priority: e.target.value }))}>
          {FOLLOWUP_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
        </select>
        <button
          type="button"
          className="btn-primary px-3 py-2 text-sm font-medium disabled:opacity-60"
          disabled={creating || !createForm.lead_id || !createForm.title.trim() || !createForm.due_date}
          onClick={async () => {
            setCreating(true);
            try {
              const selectedLead = leads.find((lead) => lead.id === createForm.lead_id);
              const saved = await api.create(createForm.lead_id, {
                title: createForm.title.trim(),
                type: createForm.type,
                due_date: createForm.due_date,
                priority: createForm.priority
              });
              setItems((prev) => [
                {
                  ...saved,
                  company_name: saved.company_name ?? selectedLead?.company_name ?? null,
                  lead_title: saved.lead_title ?? selectedLead?.title ?? saved.lead_title
                },
                ...prev
              ]);
              setCreateForm((prev) => ({ ...prev, title: "", due_date: "", type: "call", priority: "medium" }));
              toast.success("Follow-up scheduled");
            } finally {
              setCreating(false);
            }
          }}
        >
          {creating ? "Adding..." : "Add follow-up"}
        </button>
      </div>

      <div className="panel grid grid-cols-1 gap-2 p-3 md:grid-cols-4">
        <select className="input-ui px-2 py-2 text-sm" value={filters.statusQuick} onChange={(e) => setFilters((prev) => ({ ...prev, statusQuick: e.target.value }))}>
          <option value="all">All timelines</option>
          <option value="overdue">Overdue</option>
          <option value="today">Today</option>
          <option value="this_week">This week</option>
          <option value="next_week">Next week</option>
        </select>
        <select className="input-ui px-2 py-2 text-sm" value={filters.type} onChange={(e) => setFilters((prev) => ({ ...prev, type: e.target.value }))}>
          <option value="all">All types</option>
          {FOLLOWUP_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
        </select>
        <div className="relative">
          <input
            className="input-ui w-full px-2 py-2 text-sm"
            placeholder="Search title or company"
            value={filters.search}
            autoComplete="off"
            onFocus={() => setShowSearchList(true)}
            onBlur={() => setTimeout(() => setShowSearchList(false), 120)}
            onChange={(e) => {
              setFilters((prev) => ({ ...prev, search: e.target.value }));
              setShowSearchList(true);
            }}
          />
          {showSearchList && filteredSearchSuggestions.length ? (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-[var(--border)] bg-[var(--surface)] shadow">
              {filteredSearchSuggestions.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--background)]"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setFilters((prev) => ({ ...prev, search: name }));
                    setShowSearchList(false);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex gap-1 text-xs">
          {["urgent", "high", "medium", "low"].map((p) => (
            <button key={p} type="button" className={`rounded-full px-2 py-1 ${filters.priority.includes(p) ? "bg-[var(--anchor)] text-white" : "bg-[var(--background)]"}`} onClick={() => setFilters((prev) => ({ ...prev, priority: prev.priority.includes(p) ? prev.priority.filter((x) => x !== p) : [...prev.priority, p] }))}>{p}</button>
          ))}
        </div>
      </div>

      {!api.loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => setSelectedCompany("all")}
            className={`panel cursor-pointer p-4 text-left transition hover:border-[var(--primary)] ${selectedCompany === "all" ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : ""}`}
          >
            <p className="text-base font-bold">All Companies</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">No of follow-ups: {baseVisible.length}</p>
          </button>
          {companyCards.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => setSelectedCompany(item.name)}
              className={`panel cursor-pointer p-4 text-left transition hover:border-[var(--primary)] ${selectedCompany === item.name ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : ""}`}
            >
              <p className="text-base font-bold">{item.name}</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">No of follow-ups: {item.count}</p>
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        {api.loading ? <TableSkeleton columns={4} /> : null}
        {visible.map((item) => (
          <FollowupCard
            key={item.id}
            item={item}
            onCompleteClick={async () => {
              try {
                await api.complete(item.id, { outcome: "Completed from follow-ups board" });
                setItems((prev) => prev.filter((row) => row.id !== item.id));
                toast.success("Follow-up completed");
              } catch (err) {
                toast.error(err?.message ?? "Failed to complete follow-up");
              }
            }}
            onCancel={async () => {
              try {
                const updated = await api.cancel(item.id);
                setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
                toast.success("Changes saved");
              } catch (err) {
                toast.error(err?.message ?? "Failed to cancel follow-up");
              }
            }}
            onDelete={async () => {
              try {
                await api.remove(item.id);
                setItems((prev) => prev.filter((row) => row.id !== item.id));
                toast.success("Follow-up deleted");
              } catch (err) {
                toast.error(err?.message ?? "Failed to delete follow-up");
              }
            }}
          />
        ))}
        {!api.loading && !visible.length ? <p className="text-sm text-[var(--text-secondary)]">No follow-ups found for current filters.</p> : null}
      </div>
    </section>
  );
}

