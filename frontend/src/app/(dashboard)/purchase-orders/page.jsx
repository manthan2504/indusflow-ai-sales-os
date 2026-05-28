"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePurchaseOrders } from "@/hooks/use-purchase-orders";

function inr(v) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v || 0)); }
function formatDate(v) { if (!v) return "-"; const d = new Date(v); if (Number.isNaN(d.getTime())) return "-"; return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; }

export default function PurchaseOrdersPage() {
  usePageTitle("Purchase Orders | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const api = usePurchaseOrders();
  const router = useRouter();
  const isAccountant = user?.role === "accountant";
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedVendor, setSelectedVendor] = useState("ALL");
  const [toDelete, setToDelete] = useState(null);

  async function load() {
    const rows = await api.list();
    setItems(rows ?? []);
  }

  useEffect(() => { void load(); }, []);

  const vendorCards = useMemo(() => {
    const map = new Map();
    items.forEach((item) => {
      const key = item.vendor_display_name || item.vendor_name || "Unknown Vendor";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [{ name: "All Vendors", count: items.length }, ...Array.from(map.entries()).map(([name, count]) => ({ name, count }))];
  }, [items]);

  const filtered = useMemo(() => {
    let rows = items;
    if (selectedVendor !== "ALL") rows = rows.filter((r) => (r.vendor_display_name || r.vendor_name || "Unknown Vendor") === selectedVendor);
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => [r.po_number, r.vendor_name, r.vendor_display_name, r.status].some((v) => String(v ?? "").toLowerCase().includes(q)));
  }, [items, selectedVendor, search]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Purchase Orders</h1>
          <p className="text-sm text-[var(--text-secondary)]">Total PO value: {inr(filtered.reduce((s, i) => s + Number(i.total_amount || 0), 0))}</p>
        </div>
        {!isAccountant ? <button className="btn-primary px-3 py-2 text-sm" onClick={() => router.push("/purchase-orders/new")}>Create Purchase Order</button> : null}
      </div>

      <div className="panel grid grid-cols-1 gap-2 p-4 md:grid-cols-3">
        <input className="input-ui px-3 py-2" placeholder="Search PO / Vendor / Status" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="text-sm text-[var(--text-secondary)] md:col-span-2">Sequence starts with #PO0001 and auto-increments globally.</div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {vendorCards.map((card) => {
          const isAll = card.name === "All Vendors";
          const selected = (isAll && selectedVendor === "ALL") || (!isAll && selectedVendor === card.name);
          return <button key={card.name} className={`panel p-4 text-left transition ${selected ? "ring-2 ring-[var(--accent)]" : "hover:border-[var(--accent)]"}`} onClick={() => setSelectedVendor(isAll ? "ALL" : card.name)}><p className="text-sm text-[var(--text-secondary)]">{card.name}</p><p className="mt-1 text-base font-semibold">No of POs: {card.count}</p></button>;
        })}
      </div>

      <div className="panel min-h-[360px] p-4">
        {api.loading ? <TableSkeleton columns={6} /> : null}
        {!api.loading ? (
          <table className="w-full text-sm">
            <thead><tr><th className="px-3 py-2 text-left">PO ID</th><th className="px-3 py-2 text-left">Vendor</th><th className="px-3 py-2 text-left">Created</th><th className="px-3 py-2 text-left">Expected Delivery</th><th className="px-3 py-2 text-left">Total</th><th className="px-3 py-2 text-left">Action</th></tr></thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="border-t border-[var(--border)]">
                  <td className="px-3 py-3"><Link href={`/purchase-orders/${item.id}`} className="font-medium hover:text-[var(--primary)]">#{item.po_number}</Link></td>
                  <td className="px-3 py-3">{item.vendor_display_name || item.vendor_name}</td>
                  <td className="px-3 py-3">{formatDate(item.order_date || item.created_at)}</td>
                  <td className="px-3 py-3">{formatDate(item.expected_delivery_date)}</td>
                  <td className="px-3 py-3">{inr(item.total_amount)}</td>
                  <td className="px-3 py-3">{!isAccountant ? <button className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={() => setToDelete(item)}>Delete PO</button> : <span className="text-xs text-[var(--text-secondary)]">Read only</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>

      {!isAccountant ? <ConfirmDialog open={Boolean(toDelete)} title={`Delete #${toDelete?.po_number}?`} message="This action permanently deletes this purchase order." confirmLabel="Delete PO" onClose={() => setToDelete(null)} onConfirm={async () => {
        if (!toDelete) return;
        try { await api.remove(toDelete.id); toast.success("Purchase order deleted"); setToDelete(null); await load(); }
        catch (err) { toast.error(err?.message ?? "Failed to delete purchase order"); }
      }} /> : null}
    </section>
  );
}
