"use client";

import { useEffect, useMemo, useState } from "react";
import { getStoredToken } from "@/lib/auth-storage";

function emptyItem() {
  return { item_name: "", description: "", quantity: "", unit: "" };
}

function buildScopeDescription(scope, items) {
  const lines = [];
  if (scope?.trim()) lines.push(scope.trim());
  lines.push("RFQ Items:");
  items.forEach((row, index) => {
    const itemName = row.item_name?.trim() || `Item ${index + 1}`;
    const qty = row.quantity?.toString().trim() || "-";
    const unit = row.unit?.trim() || "-";
    const desc = row.description?.trim() || "-";
    lines.push(`${index + 1}. ${itemName} | Qty: ${qty} | Unit: ${unit} | Description: ${desc}`);
  });
  return lines.join("\n");
}

export function RFQForm({ open, form, setForm, onClose, onSubmit, submitting, companyId }) {
  const [errors, setErrors] = useState({});
  const [contacts, setContacts] = useState([]);
  const [items, setItems] = useState([emptyItem()]);
  const urgency = useMemo(() => {
    if (!form.submission_deadline) return null;
    const today = new Date(new Date().toDateString());
    const ddl = new Date(form.submission_deadline);
    if (ddl < today) return "Submission deadline is in the past";
    const days = Math.ceil((ddl - today) / 86400000);
    if (days <= 3) return "Submission deadline is within 3 days";
    return null;
  }, [form.submission_deadline]);

  useEffect(() => {
    if (!companyId) {
      setContacts([]);
      return;
    }
    const token = getStoredToken();
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies/${companyId}/contacts`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => res.json())
      .then((body) => setContacts((body.data ?? []).filter((item) => item.is_active)))
      .catch(() => setContacts([]));
  }, [companyId]);

  useEffect(() => {
    if (!open) {
      setItems([emptyItem()]);
      setErrors({});
    }
  }, [open]);

  if (!open) return null;
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const setItem = (index, key, value) => setItems((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const addItem = () => setItems((prev) => [...prev, emptyItem()]);
  const removeItem = (index) => setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));

  const submit = () => {
    const hasAtLeastOneValid = items.some((row) => row.item_name?.trim() && row.quantity?.toString().trim() && row.unit?.trim());
    const nextErrors = {
      title: form.title?.trim() ? "" : "RFQ title is required",
      received_date: form.received_date ? "" : "Received date is required",
      items: hasAtLeastOneValid ? "" : "Add at least one item with name, quantity and unit"
    };
    setErrors(nextErrors);
    if (nextErrors.title || nextErrors.received_date || nextErrors.items) return;
    const cleanItems = items.filter((row) => row.item_name?.trim() || row.description?.trim() || row.quantity?.toString().trim() || row.unit?.trim());
    const payload = {
      ...form,
      scope_description: buildScopeDescription(form.scope_description ?? "", cleanItems),
      rfq_items: cleanItems
    };
    onSubmit(payload);
  };

  return (
    <div className="fixed inset-0 z-30 bg-black/40 p-4">
      <div className="mx-auto mt-6 max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-[var(--surface)] p-5">
        <h3 className="text-lg font-semibold">Create RFQ</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <input className={`input-ui px-3 py-2 text-sm ${errors.title ? "input-error" : ""}`} placeholder="RFQ title" value={form.title ?? ""} onChange={(e) => set("title", e.target.value)} />
          <input className="input-ui px-3 py-2 text-sm" placeholder="Customer RFQ reference (optional)" value={form.rfq_number ?? ""} onChange={(e) => set("rfq_number", e.target.value)} />
          {companyId ? (
            <select className="input-ui px-3 py-2 text-sm md:col-span-2" value={form.contact_id ?? ""} onChange={(e) => set("contact_id", e.target.value || null)}>
              <option value="">Customer contact (optional)</option>
              {contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} - {contact.email}</option>)}
            </select>
          ) : null}
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Received date</label>
            <input className={`input-ui w-full px-3 py-2 text-sm ${errors.received_date ? "input-error" : ""}`} type="date" value={form.received_date ?? ""} onChange={(e) => set("received_date", e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Submission deadline (optional)</label>
            <input className="input-ui w-full px-3 py-2 text-sm" type="date" value={form.submission_deadline ?? ""} onChange={(e) => set("submission_deadline", e.target.value)} />
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-semibold">Customer Requested Items</h4>
            <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={addItem}>+ Add row</button>
          </div>
          <div className="overflow-x-auto rounded-md border border-[var(--border)]">
            <table className="min-w-full text-sm">
              <thead className="bg-[var(--background)] text-left">
                <tr>
                  <th className="px-2 py-2">Item name</th>
                  <th className="px-2 py-2">Description (optional)</th>
                  <th className="px-2 py-2 w-28">Qty</th>
                  <th className="px-2 py-2 w-28">Unit</th>
                  <th className="px-2 py-2 w-16">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row, index) => (
                  <tr key={`row-${index}`} className="border-t border-[var(--border)]">
                    <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.item_name} onChange={(e) => setItem(index, "item_name", e.target.value)} placeholder="e.g. HDPE Elbow 4 inch" /></td>
                    <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.description} onChange={(e) => setItem(index, "description", e.target.value)} placeholder="Grade/specification" /></td>
                    <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" type="number" min="0" value={row.quantity} onChange={(e) => setItem(index, "quantity", e.target.value)} placeholder="0" /></td>
                    <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.unit} onChange={(e) => setItem(index, "unit", e.target.value)} placeholder="pcs/kg/mtr" /></td>
                    <td className="px-2 py-2"><button type="button" className="text-xs text-[var(--critical)]" onClick={() => removeItem(index)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <textarea className="input-ui mt-4 min-h-20 w-full px-3 py-2 text-sm" placeholder="Additional customer notes (optional)" value={form.scope_description ?? ""} onChange={(e) => set("scope_description", e.target.value)} />

        {errors.title ? <p className="mt-2 text-xs text-[var(--critical)]">{errors.title}</p> : null}
        {errors.received_date ? <p className="mt-1 text-xs text-[var(--critical)]">{errors.received_date}</p> : null}
        {errors.items ? <p className="mt-1 text-xs text-[var(--critical)]">{errors.items}</p> : null}
        {urgency ? <p className="mt-1 text-xs text-[var(--critical)]">{urgency}</p> : null}

        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary px-3 py-2" onClick={onClose}>Cancel</button>
          <button className="btn-primary px-3 py-2" disabled={submitting} onClick={submit}>{submitting ? "Saving..." : "Create RFQ"}</button>
        </div>
      </div>
    </div>
  );
}
