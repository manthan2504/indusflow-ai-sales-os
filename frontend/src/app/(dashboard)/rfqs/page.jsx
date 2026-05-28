"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { RFQCard } from "@/components/rfqs/RFQCard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { useRFQs } from "@/hooks/use-rfqs";
import { toast } from "sonner";

const DEFAULT_FILTERS = {
  status: "",
  search: "",
  assigned_rep: "",
  quick: ""
};

function toIso(date) {
  return date.toISOString().slice(0, 10);
}

function getDeadlineRange(quick) {
  if (!quick) return {};
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (quick === "overdue") {
    return { deadline_to: toIso(new Date(today.getTime() - 86400000)) };
  }
  if (quick === "today") {
    const d = toIso(today);
    return { deadline_from: d, deadline_to: d };
  }
  if (quick === "this_week") {
    const end = new Date(today);
    end.setDate(end.getDate() + 6);
    return { deadline_from: toIso(today), deadline_to: toIso(end) };
  }
  if (quick === "this_month") {
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { deadline_from: toIso(today), deadline_to: toIso(end) };
  }
  return {};
}

export default function RFQsPage() {
  usePageTitle("RFQs | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const api = useRFQs();
  const [items, setItems] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [showSearchList, setShowSearchList] = useState(false);
  const [menuRfqId, setMenuRfqId] = useState(null);
  const [rfqToDelete, setRfqToDelete] = useState(null);

  const storageKey = useMemo(() => (user?.id ? `rfqs_filters_${user.id}` : null), [user?.id]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      setFilters((prev) => ({ ...prev, ...parsed }));
      setSearchInput(parsed.search ?? "");
    } catch {
      setFilters(DEFAULT_FILTERS);
      setSearchInput("");
    }
  }, [storageKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (storageKey) {
      window.localStorage.setItem(storageKey, JSON.stringify(filters));
    }
  }, [filters, storageKey]);

  const loadList = useCallback(async (activeFilters) => {
    const range = getDeadlineRange(activeFilters.quick);
    const query = {
      status: activeFilters.status,
      assigned_rep: activeFilters.assigned_rep,
      ...range
    };
    const rows = await api.fetchGlobal(query);
    setItems(rows ?? []);
  }, [api.fetchGlobal]);

  useEffect(() => {
    void loadList(filters);
  }, [filters.status, filters.assigned_rep, filters.quick, loadList]);

  useRefreshOnReturn(() => loadList(filters));

  const visibleItems = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((rfq) => {
      const haystack = `${rfq.title ?? ""} ${rfq.rfq_number ?? ""} ${rfq.lead_title ?? ""} ${rfq.company_name ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [items, filters.search]);

  const searchSuggestions = useMemo(() => {
    const values = new Set();
    const activeStatuses = new Set(["received", "under_review", "quoted", "negotiation"]);
    for (const row of items) {
      if (!activeStatuses.has(String(row.status ?? ""))) continue;
      if (row.company_name?.trim()) values.add(row.company_name.trim());
      if (row.title?.trim()) values.add(row.title.trim());
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredSearchSuggestions = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return [];
    return searchSuggestions.filter((name) => name.toLowerCase().includes(q)).slice(0, 8);
  }, [searchInput, searchSuggestions]);

  return (
    <section className="space-y-4">
      <div>
        <p className="page-kicker">Inbox to Quote</p>
        <h1 className="mt-2 text-[1.75rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">RFQs</h1>
      </div>

      <div className="panel grid grid-cols-1 gap-2 p-4 md:grid-cols-4">
        <select className="input-ui px-3 py-2" value={filters.status} onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}>
          <option value="">All statuses</option>
          <option value="pending">Pending (received + under_review)</option>
          <option value="received">Received</option>
          <option value="under_review">Under review</option>
          <option value="quoted">Quoted</option>
          <option value="negotiation">Negotiation</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <div className="relative">
          <input
            className="input-ui w-full px-3 py-2"
            placeholder="Search lead / company / RFQ #"
            value={searchInput}
            autoComplete="off"
            onFocus={() => setShowSearchList(true)}
            onBlur={() => setTimeout(() => setShowSearchList(false), 120)}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setShowSearchList(true);
            }}
          />
          {showSearchList && filteredSearchSuggestions.length ? (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-[16px] border border-[var(--glass-border)] bg-[rgba(255,255,255,0.9)] shadow-lg backdrop-blur-xl dark:bg-[rgba(10,14,24,0.94)]">
              {filteredSearchSuggestions.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm transition hover:bg-[var(--glass-bg)]"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSearchInput(name);
                    setShowSearchList(false);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <select className="input-ui px-3 py-2" value={filters.quick} onChange={(e) => setFilters((p) => ({ ...p, quick: e.target.value }))}>
          <option value="">Deadline range</option>
          <option value="overdue">Overdue</option>
          <option value="today">Today</option>
          <option value="this_week">This week</option>
          <option value="this_month">This month</option>
        </select>

        <input
          className="input-ui px-3 py-2"
          placeholder="Assigned rep id"
          value={filters.assigned_rep}
          onChange={(e) => setFilters((p) => ({ ...p, assigned_rep: e.target.value }))}
        />
      </div>

      <div className="grid gap-3">
        {api.loading ? <TableSkeleton columns={4} /> : null}
        {visibleItems.map((rfq) => (
          <RFQCard
            key={rfq.id}
            rfq={rfq}
            menuOpen={menuRfqId === rfq.id}
            onOpenMenu={() => setMenuRfqId(rfq.id)}
            onCloseMenu={() => setMenuRfqId(null)}
            onDelete={() => {
              setMenuRfqId(null);
              setRfqToDelete(rfq);
            }}
          />
        ))}
        {!api.loading && !visibleItems.length ? <div className="panel p-6 text-sm"><p className="font-semibold text-[var(--text-strong)]">No RFQs found for current filters</p><p className="text-[var(--text-secondary)]">Try adjusting your filters to view matching RFQs</p></div> : null}
      </div>
      <ConfirmDialog
        open={Boolean(rfqToDelete)}
        title={`Delete ${rfqToDelete?.title ?? "RFQ"}?`}
        message="This action permanently deletes this RFQ record."
        confirmLabel="Delete RFQ"
        onClose={() => setRfqToDelete(null)}
        onConfirm={async () => {
          if (!rfqToDelete?.id) return;
          try {
            await api.remove(rfqToDelete.id);
            toast.success("RFQ deleted");
            setRfqToDelete(null);
            await loadList();
          } catch (err) {
            toast.error(err?.message ?? "Failed to delete RFQ");
          }
        }}
      />
    </section>
  );
}
