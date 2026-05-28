"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LineItemsTable } from "@/components/quotations/LineItemsTable";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePurchaseOrders } from "@/hooks/use-purchase-orders";
import { useVendors } from "@/hooks/use-vendors";
import { useVendorContacts } from "@/hooks/use-vendor-contacts";

export default function NewPurchaseOrderPage() {
  usePageTitle("Create Purchase Order | IndusFlow AI Sales OS");
  const router = useRouter();
  const poApi = usePurchaseOrders();
  const vendorsApi = useVendors({ page: 1, limit: 100 });
  const contactsApi = useVendorContacts();
  const [contacts, setContacts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ vendor_id: "", contact_id: "", order_date: new Date().toISOString().slice(0, 10), expected_delivery_date: "", payment_terms: "", notes: "", billing_address: "", shipping_address: "", discount_pct: 0 });
  const [rows, setRows] = useState([{ description: "", quantity: 1, unit: "Nos", unit_price: 0, tax_code: "gst_18", hsn_code: "" }]);

  useEffect(() => { void vendorsApi.list(); }, []);

  useEffect(() => {
    if (!form.vendor_id) { setContacts([]); return; }
    void (async () => {
      try {
        const rows = await contactsApi.list(form.vendor_id);
        setContacts((rows ?? []).filter((c) => c.is_active));
      } catch {
        setContacts([]);
      }
    })();
  }, [form.vendor_id]);

  const selectedVendor = useMemo(() => vendorsApi.items.find((v) => v.id === form.vendor_id), [vendorsApi.items, form.vendor_id]);

  useEffect(() => {
    if (!selectedVendor) return;
    setForm((p) => ({ ...p, billing_address: p.billing_address || selectedVendor.billing_address || "", shipping_address: p.shipping_address || selectedVendor.shipping_address || "" }));
  }, [selectedVendor?.id]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-xl font-semibold">Create Purchase Order</h1></div>
      <div className="panel grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
        <select className="input-ui px-3 py-2" value={form.vendor_id} onChange={(e) => setForm((p) => ({ ...p, vendor_id: e.target.value, contact_id: "" }))}>
          <option value="">Select Vendor</option>
          {vendorsApi.items.map((v) => <option key={v.id} value={v.id}>{v.display_name || v.vendor_name}</option>)}
        </select>
        <select className="input-ui px-3 py-2" value={form.contact_id} onChange={(e) => setForm((p) => ({ ...p, contact_id: e.target.value }))}>
          <option value="">Kind Attention (optional)</option>
          {contacts.map((c) => <option key={c.id} value={c.id}>{c.display_name || [c.salutation, c.first_name, c.last_name].filter(Boolean).join(" ") || c.email}</option>)}
        </select>
        <input className="input-ui px-3 py-2" type="date" value={form.order_date} onChange={(e) => setForm((p) => ({ ...p, order_date: e.target.value }))} />
        <input className="input-ui px-3 py-2" type="date" value={form.expected_delivery_date} onChange={(e) => setForm((p) => ({ ...p, expected_delivery_date: e.target.value }))} />
        <input className="input-ui px-3 py-2 md:col-span-2" placeholder="Payment Terms" value={form.payment_terms} onChange={(e) => setForm((p) => ({ ...p, payment_terms: e.target.value }))} />
        <textarea className="input-ui px-3 py-2 md:col-span-2" rows={2} placeholder="Billing Address" value={form.billing_address} onChange={(e) => setForm((p) => ({ ...p, billing_address: e.target.value }))} />
        <textarea className="input-ui px-3 py-2 md:col-span-2" rows={2} placeholder="Shipping Address" value={form.shipping_address} onChange={(e) => setForm((p) => ({ ...p, shipping_address: e.target.value }))} />
        <textarea className="input-ui px-3 py-2 md:col-span-2" rows={2} placeholder="Notes" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
      </div>

      <LineItemsTable rows={rows} setRows={setRows} />

      <div className="flex justify-end gap-2">
        <button className="btn-secondary px-3 py-2" onClick={() => router.push("/purchase-orders")}>Cancel</button>
        <button disabled={saving} className="btn-primary px-3 py-2" onClick={async () => {
          if (!form.vendor_id) { toast.error("Please select vendor"); return; }
          if (!rows.some((r) => String(r.description || "").trim())) { toast.error("Add at least one line item"); return; }
          setSaving(true);
          try {
            const payload = { ...form, contact_id: form.contact_id || undefined, expected_delivery_date: form.expected_delivery_date || undefined, line_items: rows.filter((r) => String(r.description || "").trim()) };
            const saved = await poApi.create(payload);
            toast.success("Purchase order created");
            router.push(`/purchase-orders/${saved.id}`);
          } catch (err) {
            toast.error(err?.message ?? "Failed to create purchase order");
          } finally {
            setSaving(false);
          }
        }}>{saving ? "Saving..." : "Save Purchase Order"}</button>
      </div>
    </section>
  );
}
