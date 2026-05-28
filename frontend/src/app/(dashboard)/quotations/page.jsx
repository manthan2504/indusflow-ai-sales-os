"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ValidityLabel } from "@/components/quotations/validity-label";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { useQuotations } from "@/hooks/use-quotations";
import { toast } from "sonner";

const DEFAULT_FILTERS = {
  status: "",
  search: "",
  valid_until_from: "",
  valid_until_to: ""
};

function inr(v) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v || 0));
}

function formatDisplayDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function formatQuoteCode(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return "-";
  const qtMatch = value.match(/^QT(\d+)$/i);
  if (qtMatch) return `#QT${String(Number(qtMatch[1] || 0)).padStart(4, "0")}`;
  const legacyMatch = value.match(/(?:ENCON|INDUSFLOW)-\d{4}-(\d{1,})/i);
  if (legacyMatch) return `#QT${String(Number(legacyMatch[1] || 0)).padStart(4, "0")}`;
  const trailingDigits = value.match(/(\d+)$/);
  if (trailingDigits) return `#QT${String(Number(trailingDigits[1] || 0)).padStart(4, "0")}`;
  return `#${value}`;
}

function formatDocumentCode(raw, type = "quotation") {
  const value = String(raw ?? "").trim();
  if (!value) return "-";
  if (type === "invoice") {
    const invMatch = value.match(/^INV(\d+)$/i);
    if (invMatch) return `#INV${String(Number(invMatch[1] || 0)).padStart(4, "0")}`;
  }
  return formatQuoteCode(value);
}

export default function QuotationsPage() {
  usePageTitle("Quotations | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const router = useRouter();
  const api = useQuotations();
  const [items, setItems] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [selectedCompany, setSelectedCompany] = useState("ALL");
  const [menuQuoteId, setMenuQuoteId] = useState(null);
  const [quoteToDelete, setQuoteToDelete] = useState(null);
  const [deleteCascadeConfirm, setDeleteCascadeConfirm] = useState(false);

  const storageKey = useMemo(() => (user?.id ? `quotations_filters_${user.id}` : null), [user?.id]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      setFilters((prev) => ({ ...prev, ...parsed }));
    } catch {
      setFilters(DEFAULT_FILTERS);
    }
  }, [storageKey]);

  const loadList = useCallback(async (activeFilters) => {
    const apiFilters = {
      document_type: "quotation",
      status: activeFilters.status,
      valid_until_from: activeFilters.valid_until_from,
      valid_until_to: activeFilters.valid_until_to
    };
    const rows = await api.fetchGlobal(apiFilters);
    setItems(rows ?? []);
  }, [api.fetchGlobal]);

  useEffect(() => {
    if (storageKey) {
      window.localStorage.setItem(storageKey, JSON.stringify(filters));
    }
  }, [filters, storageKey]);

  useEffect(() => {
    void loadList(filters);
  }, [filters.status, filters.valid_until_from, filters.valid_until_to, loadList]);

  useRefreshOnReturn(() => loadList(filters));

  const companyCards = useMemo(() => {
    const map = new Map();
    for (const q of items) {
      const key = q.company_name || "Unassigned Company";
      map.set(key, (map.get(key) || 0) + 1);
    }
    const cards = Array.from(map.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
    const allCount = items.length;
    return [{ name: "All Companies", count: allCount }, ...cards];
  }, [items]);

  const filteredItems = useMemo(() => {
    let rows = items;
    if (selectedCompany !== "ALL") {
      rows = rows.filter((q) => (q.company_name || "Unassigned Company") === selectedCompany);
    }
    const search = String(filters.search || "").trim().toLowerCase();
    if (search) {
      rows = rows.filter((q) => {
        const quoteId = formatQuoteCode(q.quote_number).toLowerCase();
        return [
          quoteId,
          String(q.lead_title || "").toLowerCase(),
          String(q.company_name || "").toLowerCase(),
          String(q.rfq_number || "").toLowerCase()
        ].some((v) => v.includes(search));
      });
    }
    return rows;
  }, [items, selectedCompany, filters.search]);

  const total = useMemo(() => filteredItems.reduce((sum, q) => sum + Number(q.total_amount || 0), 0), [filteredItems]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="page-kicker">Documents</p>
          <h1 className="mt-2 text-[1.75rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">Quotations</h1>
        </div>
        <p className="rounded-full border border-[var(--glass-border)] bg-white/10 px-3 py-2 text-sm text-[var(--text-soft)]">Total quoted value: {inr(total)}</p>
      </div>

      <div className="panel grid grid-cols-1 gap-2 p-4 md:grid-cols-4">
        <select className="input-ui px-3 py-2" value={filters.status} onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="under_negotiation">Under negotiation</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="superseded">Superseded</option>
        </select>

        <input className="input-ui px-3 py-2" placeholder="Search quote / lead / company / RFQ" value={filters.search} onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))} />

        <input className="input-ui px-3 py-2" type="date" value={filters.valid_until_from} onChange={(e) => setFilters((p) => ({ ...p, valid_until_from: e.target.value }))} />

        <input className="input-ui px-3 py-2" type="date" value={filters.valid_until_to} onChange={(e) => setFilters((p) => ({ ...p, valid_until_to: e.target.value }))} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {companyCards.map((card) => {
          const isAll = card.name === "All Companies";
          const selected = (isAll && selectedCompany === "ALL") || (!isAll && selectedCompany === card.name);
          return (
            <button
              key={card.name}
              type="button"
              onClick={() => setSelectedCompany(isAll ? "ALL" : card.name)}
              className={`panel p-4 text-left transition ${selected ? "border-[rgba(0,201,167,0.26)] ring-1 ring-[rgba(0,201,167,0.22)]" : "hover:border-[rgba(0,201,167,0.16)]"}`}
            >
              <p className="text-sm text-[var(--text-secondary)]">{card.name}</p>
              <p className="mt-1 text-base font-semibold">No of quotes: {card.count}</p>
            </button>
          );
        })}
      </div>

      <div className="panel table-shell min-h-[360px] p-4">
        {api.loading ? <TableSkeleton columns={7} /> : null}
        {!api.loading ? (
          <table className="w-full text-sm">
          <thead className="table-head">
            <tr>
              <th className="px-3 py-2 text-left align-middle">Quote ID</th>
              <th className="px-3 py-2 text-left align-middle">Lead</th>
              <th className="px-3 py-2 text-left align-middle">Company</th>
              <th className="px-3 py-2 text-left align-middle">Status</th>
              <th className="px-3 py-2 text-left align-middle">Valid Until</th>
              <th className="px-3 py-2 text-left align-middle">Total</th>
              <th className="px-3 py-2 text-left align-middle">Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((q) => (
              <tr key={q.id} className="table-row border-t border-[var(--border)]">
                <td className="px-3 py-3 align-middle">
                  <Link href={`/quotations/${q.id}`} className="font-medium underline decoration-transparent underline-offset-2 transition hover:text-[var(--primary)] hover:decoration-current">
                    {(q.display_quote_number || formatQuoteCode(q.quote_number))} Rev{q.version}
                  </Link>
                </td>
                <td className="px-3 py-3 align-middle">{q.lead_title}</td>
                <td className="px-3 py-3 align-middle">{q.company_name || "-"}</td>
                <td className="px-3 py-3 align-middle">{q.effective_status || q.status}</td>
                <td className="px-3 py-3 align-middle">
                  <div>{formatDisplayDate(q.valid_until)}</div>
                  <ValidityLabel quotation={q} />
                </td>
                <td className="px-3 py-3 align-middle">{inr(q.total_amount)}</td>
                <td className="px-3 py-3 align-middle">
                  <div className="relative">
                    <button
                      type="button"
                      className="btn-secondary px-2 py-1 text-xs"
                      onClick={() => setMenuQuoteId((prev) => (prev === q.id ? null : q.id))}
                    >
                      ...
                    </button>
                    {menuQuoteId === q.id ? (
                      <div className="absolute right-0 z-20 mt-1 w-44 rounded-[14px] border border-[var(--glass-border)] bg-[rgba(255,255,255,0.9)] p-1 shadow-lg backdrop-blur-xl dark:bg-[rgba(10,14,24,0.94)]">
                        {q.document_type !== "invoice" ? (
                          <button
                            type="button"
                            className="w-full rounded-[10px] px-2 py-1.5 text-left text-xs transition hover:bg-[var(--glass-bg)]"
                            onClick={async () => {
                              const invoice = await api.convertToInvoice(q.id);
                              toast.success(`Invoice created as ${formatDocumentCode(invoice.quote_number, "invoice")}`);
                              setMenuQuoteId(null);
                              router.push(`/quotations/${invoice.id}`);
                            }}
                          >
                            Convert to Invoice
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="w-full rounded-[10px] px-2 py-1.5 text-left text-xs transition hover:bg-[var(--glass-bg)]"
                          onClick={async () => {
                            const duplicated = await api.duplicate(q.id);
                            toast.success(`Quotation duplicated - new draft created as ${formatQuoteCode(duplicated.quote_number)}`);
                            setMenuQuoteId(null);
                            router.push(`/quotations/${duplicated.id}/edit`);
                          }}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          className="w-full rounded-[10px] px-2 py-1.5 text-left text-xs text-[var(--critical)] transition hover:bg-[var(--glass-bg)]"
                          onClick={() => {
                            setMenuQuoteId(null);
                            setQuoteToDelete(q);
                            setDeleteCascadeConfirm(false);
                          }}
                        >
                          {q.document_type === "invoice" ? "Delete Invoice" : "Delete Quotation"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        ) : null}
        {!api.loading && !filteredItems.length ? <p className="mt-3 text-sm text-[var(--text-secondary)]">No quotations found for current filters.</p> : null}
      </div>
      <ConfirmDialog
        open={Boolean(quoteToDelete)}
        title={`Delete ${formatDocumentCode(quoteToDelete?.quote_number, quoteToDelete?.document_type)}?`}
        message={deleteCascadeConfirm
          ? "This quote was converted to invoice. Deleting this quote will also delete the corresponding invoice."
          : quoteToDelete?.document_type === "invoice"
            ? "This action permanently deletes this invoice."
            : "This action permanently deletes this quotation."}
        confirmLabel={quoteToDelete?.document_type === "invoice" ? "Delete Invoice" : "Delete Quotation"}
        onClose={() => setQuoteToDelete(null)}
        onConfirm={async () => {
          if (!quoteToDelete?.id) return;
          try {
            const qs = deleteCascadeConfirm ? "?confirm_cascade=true" : "";
            await api.remove(`${quoteToDelete.id}${qs}`);
            toast.success(quoteToDelete?.document_type === "invoice" ? "Invoice deleted" : "Quotation deleted");
            setQuoteToDelete(null);
            await loadList();
          } catch (err) {
            if (String(err?.message ?? "").includes("converted to invoice")) {
              setDeleteCascadeConfirm(true);
              toast.error("Warning: deleting quotation will also delete linked invoice. Confirm again to proceed.");
              return;
            }
            toast.error(err?.message ?? "Failed to delete document");
          }
        }}
      />
    </section>
  );
}
