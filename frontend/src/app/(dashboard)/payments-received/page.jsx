"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePaymentsReceived } from "@/hooks/use-payments-received";

function inr(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value || 0));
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

function buildEmptyForm(companyId = "") {
  return {
    company_id: companyId,
    payment_date: new Date().toISOString().slice(0, 10),
    amount: "",
    payment_mode: "bank_transfer",
    deposit_to: "Primary Bank",
    reference_number: "",
    notes: "",
    tax_deducted_amount: "0",
    allocations: []
  };
}

function PaymentModal({ open, onClose, onSubmit, outstandingInvoices, editingPayment }) {
  const [form, setForm] = useState(buildEmptyForm());

  useEffect(() => {
    if (!open) return;
    if (editingPayment) {
      setForm({
        company_id: editingPayment.company_id || "",
        payment_date: editingPayment.payment_date ? String(editingPayment.payment_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
        amount: String(editingPayment.amount || ""),
        payment_mode: editingPayment.payment_mode || "bank_transfer",
        deposit_to: editingPayment.deposit_to || "Primary Bank",
        reference_number: editingPayment.reference_number || "",
        notes: editingPayment.notes || "",
        tax_deducted_amount: String(editingPayment.tax_deducted_amount || 0),
        allocations: (editingPayment.allocations || []).map((item) => ({
          invoice_id: item.invoice_id,
          applied_amount: String(item.applied_amount || "")
        }))
      });
      return;
    }
    setForm(buildEmptyForm());
  }, [editingPayment, open]);

  const visibleInvoices = useMemo(() => {
    if (!form.company_id) return [];
    const current = outstandingInvoices.filter((item) => item.company_id === form.company_id);
    const map = new Map(current.map((item) => [item.id, item]));
    for (const allocation of editingPayment?.allocations || []) {
      if (!map.has(allocation.invoice_id)) {
        map.set(allocation.invoice_id, {
          id: allocation.invoice_id,
          quote_number: allocation.quote_number,
          lead_title: allocation.lead_title,
          company_name: allocation.company_name,
          due_date: allocation.due_date,
          outstanding_amount: Number(allocation.applied_amount || 0),
          company_id: form.company_id,
          is_edit_snapshot: true
        });
      }
    }
    return Array.from(map.values());
  }, [editingPayment?.allocations, form.company_id, outstandingInvoices]);

  const selectedCompanyName = useMemo(() => {
    return outstandingInvoices.find((item) => item.company_id === form.company_id)?.company_name || "";
  }, [form.company_id, outstandingInvoices]);

  const allocationTotal = useMemo(() => form.allocations.reduce((sum, item) => sum + Number(item.applied_amount || 0), 0), [form.allocations]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/30 p-4">
      <div className="panel mx-auto mt-8 w-full max-w-5xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{editingPayment ? "Edit Payment Received" : "Record Payment Received"}</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Mirror the Zoho-style flow: capture the payment once, then allocate it across one or more outstanding invoices.
            </p>
          </div>
          <button className="btn-secondary px-3 py-2 text-sm" onClick={onClose}>Close</button>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_1.4fr]">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Customer / Company</label>
              <select className="input-ui w-full px-3 py-2" value={form.company_id} onChange={(e) => setForm((current) => ({ ...current, company_id: e.target.value, allocations: [] }))}>
                <option value="">Select company</option>
                {Array.from(new Map(outstandingInvoices.map((item) => [item.company_id, item.company_name || "Unassigned Company"]))).map(([companyId, companyName]) => (
                  <option key={companyId} value={companyId}>{companyName}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Payment Date</label>
                <input className="input-ui w-full px-3 py-2" type="date" value={form.payment_date} onChange={(e) => setForm((current) => ({ ...current, payment_date: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Amount Received</label>
                <input className="input-ui w-full px-3 py-2" type="number" step="0.01" value={form.amount} onChange={(e) => setForm((current) => ({ ...current, amount: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Payment Mode</label>
                <select className="input-ui w-full px-3 py-2" value={form.payment_mode} onChange={(e) => setForm((current) => ({ ...current, payment_mode: e.target.value }))}>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="cheque">Cheque</option>
                  <option value="card">Card</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Deposit To</label>
                <input className="input-ui w-full px-3 py-2" value={form.deposit_to} onChange={(e) => setForm((current) => ({ ...current, deposit_to: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Reference Number</label>
                <input className="input-ui w-full px-3 py-2" value={form.reference_number} onChange={(e) => setForm((current) => ({ ...current, reference_number: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Tax Deducted / TDS</label>
                <input className="input-ui w-full px-3 py-2" type="number" step="0.01" value={form.tax_deducted_amount} onChange={(e) => setForm((current) => ({ ...current, tax_deducted_amount: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Notes</label>
              <textarea className="input-ui min-h-28 w-full px-3 py-2" value={form.notes} onChange={(e) => setForm((current) => ({ ...current, notes: e.target.value }))} />
            </div>
          </div>

          <div className="rounded-[22px] border border-[var(--border)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Allocate to Outstanding Invoices</p>
                <p className="text-xs text-[var(--text-secondary)]">{selectedCompanyName || "Select a company to view open invoices"}</p>
              </div>
              <div className="text-right text-sm">
                <p>Allocated: <span className="font-semibold">{inr(allocationTotal)}</span></p>
                <p className="text-[var(--text-secondary)]">Unapplied: {inr(Number(form.amount || 0) - allocationTotal)}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {!visibleInvoices.length ? <p className="text-sm text-[var(--text-secondary)]">No outstanding invoices available for this company.</p> : null}
              {visibleInvoices.map((item) => {
                const existingAllocation = form.allocations.find((allocation) => allocation.invoice_id === item.id);
                return (
                  <div key={item.id} className="grid gap-3 rounded-2xl border border-[var(--border)] p-3 md:grid-cols-[1.6fr_0.8fr_0.8fr] md:items-center">
                    <div>
                      <p className="font-medium">#{item.quote_number}</p>
                      <p className="text-xs text-[var(--text-secondary)]">{item.lead_title || item.company_name || "-"}</p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">Due {formatDisplayDate(item.due_date)} • Outstanding {inr(item.outstanding_amount)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => setForm((current) => {
                          const next = current.allocations.filter((allocation) => allocation.invoice_id !== item.id);
                          next.push({ invoice_id: item.id, applied_amount: String(Number(item.outstanding_amount || 0).toFixed(2)) });
                          return { ...current, allocations: next };
                        })}
                      >
                        Pay Full
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => setForm((current) => ({ ...current, allocations: current.allocations.filter((allocation) => allocation.invoice_id !== item.id) }))}
                      >
                        Clear
                      </button>
                    </div>
                    <input
                      className="input-ui w-full px-3 py-2"
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={existingAllocation?.applied_amount || ""}
                      onChange={(e) => setForm((current) => {
                        const value = e.target.value;
                        const next = current.allocations.filter((allocation) => allocation.invoice_id !== item.id);
                        if (value !== "") next.push({ invoice_id: item.id, applied_amount: value });
                        return { ...current, allocations: next };
                      })}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary px-3 py-2" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary px-3 py-2"
            onClick={() => onSubmit({
              ...form,
              amount: Number(form.amount || 0),
              tax_deducted_amount: Number(form.tax_deducted_amount || 0),
              customer_display_name: selectedCompanyName || undefined,
              allocations: form.allocations.filter((item) => Number(item.applied_amount || 0) > 0).map((item) => ({
                invoice_id: item.invoice_id,
                applied_amount: Number(item.applied_amount || 0)
              }))
            })}
          >
            {editingPayment ? "Save Payment" : "Record Payment"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PaymentsReceivedPage() {
  usePageTitle("Payments Received | IndusFlow AI Sales OS");
  const api = usePaymentsReceived();
  const [items, setItems] = useState([]);
  const [outstandingInvoices, setOutstandingInvoices] = useState([]);
  const [filters, setFilters] = useState({ search: "" });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);

  async function load(activeFilters = filters) {
    const [payments, invoices] = await Promise.all([
      api.list(activeFilters),
      api.getOutstandingInvoices()
    ]);
    setItems(payments);
    setOutstandingInvoices(invoices);
  }

  useEffect(() => {
    void load();
  }, []);

  const filteredItems = useMemo(() => {
    const search = String(filters.search || "").trim().toLowerCase();
    if (!search) return items;
    return items.filter((item) => [
      item.payment_number,
      item.company_name,
      item.customer_display_name,
      item.reference_number,
      item.invoice_numbers
    ].some((value) => String(value || "").toLowerCase().includes(search)));
  }, [filters.search, items]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Payments Received</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Track customer receipts, allocate them to invoices, and keep invoice status synced automatically.</p>
        </div>
        <button className="btn-primary px-3 py-2" onClick={() => { setEditingPayment(null); setModalOpen(true); }}>Record Payment</button>
      </div>

      <div className="panel p-4">
        <input
          className="input-ui w-full px-3 py-2 md:max-w-md"
          placeholder="Search payment no / customer / reference / invoice"
          value={filters.search}
          onChange={(e) => setFilters((current) => ({ ...current, search: e.target.value }))}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="panel p-4">
          <p className="text-sm text-[var(--text-secondary)]">Total receipts</p>
          <p className="mt-1 text-2xl font-semibold">{items.length}</p>
        </div>
        <div className="panel p-4">
          <p className="text-sm text-[var(--text-secondary)]">Collected value</p>
          <p className="mt-1 text-2xl font-semibold">{inr(items.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</p>
        </div>
        <div className="panel p-4">
          <p className="text-sm text-[var(--text-secondary)]">Unapplied value</p>
          <p className="mt-1 text-2xl font-semibold">{inr(items.reduce((sum, item) => sum + Number(item.unapplied_amount || 0), 0))}</p>
        </div>
      </div>

      <div className="panel overflow-hidden p-4">
        <div className="horizontal-scroll-indicator">
          <table className="w-full min-w-[1020px] text-sm">
            <thead>
              <tr>
                <th className="px-3 py-2 text-left">Payment No</th>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Customer</th>
                <th className="px-3 py-2 text-left">Invoices</th>
                <th className="px-3 py-2 text-left">Mode</th>
                <th className="px-3 py-2 text-left">Reference</th>
                <th className="px-3 py-2 text-left">Amount</th>
                <th className="px-3 py-2 text-left">Unapplied</th>
                <th className="px-3 py-2 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id} className="border-t border-[var(--border)]">
                  <td className="px-3 py-3 font-medium">#{item.payment_number}</td>
                  <td className="px-3 py-3">{formatDisplayDate(item.payment_date)}</td>
                  <td className="px-3 py-3">{item.company_name || item.customer_display_name || "-"}</td>
                  <td className="px-3 py-3">{item.invoice_numbers || "-"}</td>
                  <td className="px-3 py-3">{item.payment_mode ? String(item.payment_mode).replace(/_/g, " ") : "-"}</td>
                  <td className="px-3 py-3">{item.reference_number || "-"}</td>
                  <td className="px-3 py-3">{inr(item.amount)}</td>
                  <td className="px-3 py-3">{inr(item.unapplied_amount)}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn-secondary px-2 py-1 text-xs"
                        onClick={async () => {
                          try {
                            const full = await api.getById(item.id);
                            setEditingPayment(full);
                            setModalOpen(true);
                          } catch (err) {
                            toast.error(err?.message ?? "Failed to load payment");
                          }
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]"
                        onClick={async () => {
                          try {
                            await api.remove(item.id);
                            toast.success("Payment deleted");
                            await load();
                          } catch (err) {
                            toast.error(err?.message ?? "Failed to delete payment");
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filteredItems.length ? <p className="mt-3 text-sm text-[var(--text-secondary)]">No payments received found.</p> : null}
      </div>

      <PaymentModal
        open={modalOpen}
        editingPayment={editingPayment}
        outstandingInvoices={outstandingInvoices}
        onClose={() => {
          setModalOpen(false);
          setEditingPayment(null);
        }}
        onSubmit={async (payload) => {
          if (!payload.company_id) {
            toast.error("Select a company");
            return;
          }
          if (!payload.allocations.length) {
            toast.error("Allocate the payment to at least one invoice");
            return;
          }
          try {
            if (editingPayment?.id) {
              await api.update(editingPayment.id, payload);
              toast.success("Payment updated");
            } else {
              await api.create(payload);
              toast.success("Payment recorded");
            }
            setModalOpen(false);
            setEditingPayment(null);
            await load();
          } catch (err) {
            toast.error(err?.message ?? "Failed to save payment");
          }
        }}
      />
    </section>
  );
}
