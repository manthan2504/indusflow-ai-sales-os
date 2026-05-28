"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { DetailPageSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePurchaseOrders } from "@/hooks/use-purchase-orders";
import { getApiBaseUrl } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

function inr(v) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v || 0)); }
function formatDate(v) { if (!v) return "-"; const d = new Date(v); if (Number.isNaN(d.getTime())) return "-"; return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; }

export default function PurchaseOrderDetailPage() {
  usePageTitle("Purchase Order Preview | IndusFlow AI Sales OS");
  const params = useParams();
  const router = useRouter();
  const api = usePurchaseOrders();
  const [po, setPo] = useState(null);

  async function load() {
    const row = await api.getById(params.id);
    setPo(row);
  }

  useEffect(() => { if (params?.id) void load(); }, [params?.id]);

  async function downloadPdf() {
    const res = await fetch(`${getApiBaseUrl()}/api/purchase-orders/${params.id}/pdf`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
    if (!res.ok) throw new Error("Failed to download PDF");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${po?.po_number || "purchase-order"}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (!po) return <DetailPageSkeleton />;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Purchase Order Preview</h1>
          <p className="mt-1 text-[22px] font-medium">#{po.po_number}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary px-3 py-2" onClick={() => router.push("/purchase-orders")}>Back</button>
          <button className="btn-secondary px-3 py-2" onClick={async () => { try { await downloadPdf(); } catch (err) { toast.error(err?.message ?? "Failed to download PDF"); } }}>Download PDF</button>
        </div>
      </div>

      <div className="panel p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <p><strong>Vendor:</strong> {po.vendor_display_name || po.vendor_name}</p>
          <p><strong>Kind Attention:</strong> {po.contact_display_name || [po.first_name, po.last_name].filter(Boolean).join(" ") || "-"}</p>
          <p><strong>Order Date:</strong> {formatDate(po.order_date)}</p>
          <p><strong>Expected Delivery:</strong> {formatDate(po.expected_delivery_date)}</p>
        </div>
      </div>

      <div className="panel p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="px-3 py-2 text-left">#</th><th className="px-3 py-2 text-left">Description</th><th className="px-3 py-2 text-left">Part</th><th className="px-3 py-2 text-left">Qty</th><th className="px-3 py-2 text-left">Unit</th><th className="px-3 py-2 text-left">Unit Price</th><th className="px-3 py-2 text-left">Tax</th><th className="px-3 py-2 text-left">HSN</th><th className="px-3 py-2 text-left">Total</th></tr></thead>
          <tbody>
            {(po.line_items || []).map((row, idx) => {
              const taxable = Number(row.line_total || 0);
              const taxPct = Number(row.tax_pct || 0);
              const total = taxable + (taxable * taxPct / 100);
              return <tr key={row.id || idx} className="border-t border-[var(--border)]"><td className="px-3 py-3">{idx + 1}</td><td className="px-3 py-3">{row.description}</td><td className="px-3 py-3">{row.part_number || ""}</td><td className="px-3 py-3">{Number(row.quantity || 0).toFixed(3)}</td><td className="px-3 py-3">{row.unit || ""}</td><td className="px-3 py-3">{inr(row.unit_price)}</td><td className="px-3 py-3">{taxPct}%</td><td className="px-3 py-3">{row.hsn_code || ""}</td><td className="px-3 py-3">{inr(total)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>

      <div className="panel p-4">
        <p>Subtotal: {inr(po.subtotal)}</p>
        <p>Discount: {inr(po.discount_amount)}</p>
        <p>Tax Amount: {inr(po.tax_amount)}</p>
        <p className="font-semibold">Grand Total: {inr(po.total_amount)}</p>
      </div>
    </section>
  );
}
