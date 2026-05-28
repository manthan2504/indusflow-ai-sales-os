"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";
import { usePageTitle } from "@/hooks/use-page-title";
import { useQuotations } from "@/hooks/use-quotations";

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

function formatInvoiceCode(raw) {
  const value = String(raw ?? "").trim();
  const invMatch = value.match(/^INV(\d+)$/i);
  if (invMatch) return `#INV${String(Number(invMatch[1] || 0)).padStart(4, "0")}`;
  return value ? `#${value}` : "-";
}

export default function InvoicesPage() {
  usePageTitle("Invoices | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const api = useQuotations();
  const router = useRouter();
  const isAccountant = user?.role === "accountant";
  const [items, setItems] = useState([]);
  const [invoiceToDelete, setInvoiceToDelete] = useState(null);
  const [selectedCompany, setSelectedCompany] = useState("ALL");
  const [filters, setFilters] = useState({
    search: "",
    valid_until_from: "",
    valid_until_to: ""
  });

  async function load(activeFilters = filters) {
    setItems(await api.fetchGlobal({
      document_type: "invoice",
      valid_until_from: activeFilters.valid_until_from || undefined,
      valid_until_to: activeFilters.valid_until_to || undefined
    }));
  }

  useEffect(() => {
    void load();
  }, [filters.valid_until_from, filters.valid_until_to]);

  const companyCards = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      const key = item.company_name || "Unassigned Company";
      map.set(key, (map.get(key) || 0) + 1);
    }
    const cards = Array.from(map.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
    return [{ name: "All Companies", count: items.length }, ...cards];
  }, [items]);

  const filteredItems = useMemo(() => {
    let rows = items;
    if (selectedCompany !== "ALL") {
      rows = rows.filter((item) => (item.company_name || "Unassigned Company") === selectedCompany);
    }
    const search = String(filters.search || "").trim().toLowerCase();
    if (search) {
      rows = rows.filter((item) => {
        const invoiceId = formatInvoiceCode(item.quote_number).toLowerCase();
        return [
          invoiceId,
          String(item.lead_title || "").toLowerCase(),
          String(item.company_name || "").toLowerCase(),
          String(item.rfq_number || "").toLowerCase()
        ].some((value) => value.includes(search));
      });
    }
    return rows;
  }, [filters.search, items, selectedCompany]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Invoices</h1>
        <p className="text-sm">Total invoiced value: {inr(filteredItems.reduce((sum, item) => sum + Number(item.total_amount || 0), 0))}</p>
      </div>

      <div className="panel grid grid-cols-1 gap-2 p-4 md:grid-cols-3">
        <input
          className="input-ui px-3 py-2"
          placeholder="Search invoice / lead / company / RFQ"
          value={filters.search}
          onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
        />
        <input
          className="input-ui px-3 py-2"
          type="date"
          value={filters.valid_until_from}
          onChange={(e) => setFilters((prev) => ({ ...prev, valid_until_from: e.target.value }))}
        />
        <input
          className="input-ui px-3 py-2"
          type="date"
          value={filters.valid_until_to}
          onChange={(e) => setFilters((prev) => ({ ...prev, valid_until_to: e.target.value }))}
        />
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
              className={`panel p-4 text-left transition ${selected ? "ring-2 ring-[var(--accent)]" : "hover:border-[var(--accent)]"}`}
            >
              <p className="text-sm text-[var(--text-secondary)]">{card.name}</p>
              <p className="mt-1 text-base font-semibold">No of invoices: {card.count}</p>
            </button>
          );
        })}
      </div>

      <div className="panel min-h-[360px] p-4">
        {api.loading ? <TableSkeleton columns={6} /> : null}
        {!api.loading ? (
          <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="px-3 py-2 text-left">Invoice ID</th>
              <th className="px-3 py-2 text-left">Lead</th>
              <th className="px-3 py-2 text-left">Company</th>
              <th className="px-3 py-2 text-left">Due Date</th>
              <th className="px-3 py-2 text-left">Payment</th>
              <th className="px-3 py-2 text-left">Created</th>
              <th className="px-3 py-2 text-left">Total</th>
              <th className="px-3 py-2 text-left">Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((item) => (
              <tr key={item.id} className="border-t border-[var(--border)]">
                <td className="px-3 py-3">
                  <Link href={`/quotations/${item.id}?from=invoices`} className="font-medium hover:text-[var(--primary)]">
                    {formatInvoiceCode(item.quote_number)}
                  </Link>
                </td>
                <td className="px-3 py-3">{item.lead_title}</td>
                <td className="px-3 py-3">{item.company_name || "-"}</td>
                <td className="px-3 py-3">{formatDisplayDate(item.due_date)}</td>
                <td className="px-3 py-3">{String(item.payment_status || "unpaid").replace(/_/g, " ")}</td>
                <td className="px-3 py-3">{formatDisplayDate(item.created_at)}</td>
                <td className="px-3 py-3">{inr(item.total_amount)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-secondary px-2 py-1 text-xs" onClick={() => router.push(`/quotations/${item.id}?from=invoices`)}>{isAccountant ? "View Invoice" : "Send Email"}</button>
                    {!isAccountant ? <button className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={() => setInvoiceToDelete(item)}>Delete Invoice</button> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        ) : null}
        {!api.loading && !filteredItems.length ? <p className="mt-3 text-sm text-[var(--text-secondary)]">No invoices found for current filters.</p> : null}
      </div>
      {!isAccountant ? <ConfirmDialog
        open={Boolean(invoiceToDelete)}
        title={`Delete ${formatInvoiceCode(invoiceToDelete?.quote_number)}?`}
        message="This action permanently deletes this invoice."
        confirmLabel="Delete Invoice"
        onClose={() => setInvoiceToDelete(null)}
        onConfirm={async () => {
          if (!invoiceToDelete?.id) return;
          try {
            await api.remove(invoiceToDelete.id);
            toast.success("Invoice deleted");
            setInvoiceToDelete(null);
            await load();
          } catch (err) {
            toast.error(err?.message ?? "Failed to delete invoice");
          }
        }}
      /> : null}
    </section>
  );
}
