"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LineItemsTable } from "@/components/quotations/LineItemsTable";
import { DetailPageSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useQuotations } from "@/hooks/use-quotations";
import { getStoredToken } from "@/lib/auth-storage";
import { toast } from "sonner";

const GST_TREATMENTS = [
  "Registered Business - Regular",
  "Registered Business - Composition",
  "Unregistered Business",
  "Consumer",
  "SEZ",
  "Overseas"
];

const DEFAULT_TERMS = [
  "1. Validity - 30 days from date of quotation.",
  "2. Delivery - To be confirmed at order stage based on final scope.",
  "3. Payment - As mutually agreed in the purchase order.",
  "4. Freight - Extra as applicable."
].join("\n");

function formatDisplayDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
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
  return `#${value}`;
}

function toDateInputValue(value) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const ddmmyyyy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function taxCodeFromPct(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return "gst_18";
  if (n === 0) return "gst_0";
  if (n === 5) return "gst_5";
  if (n === 12) return "gst_12";
  if (n === 18) return "gst_18";
  if (n === 28) return "gst_28";
  return "gst_18";
}

function taxPctFromCode(code) {
  switch (String(code || "").toLowerCase()) {
    case "non_taxable":
    case "non_gst_supply":
    case "gst_0":
      return 0;
    case "gst_5":
      return 5;
    case "gst_12":
      return 12;
    case "gst_18":
      return 18;
    case "gst_28":
      return 28;
    default:
      return 18;
  }
}

function buildUpdatePayload(form, rows) {
  const normalizedRows = rows.map((row) => ({
    ...row,
    tax_code: row.tax_code || taxCodeFromPct(form.tax_pct),
    tax_pct: taxPctFromCode(row.tax_code || taxCodeFromPct(form.tax_pct))
  }));
  return {
    ...form,
    valid_until: toDateInputValue(form.valid_until),
    line_items: normalizedRows
  };
}

function formatAttentionName(contact) {
  const name = String(contact?.name ?? "").trim();
  if (name) return name;
  const email = String(contact?.email ?? "").trim().toLowerCase();
  const local = email.includes("@") ? email.split("@")[0] : email;
  if (!local) return "Contact";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function InputField({ label, error, children }) {
  return (
    <div>
      <label className="mb-1 block text-xs text-[var(--text-secondary)]">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-[var(--critical)]">{error}</p> : null}
    </div>
  );
}

export default function EditQuotationPage({ params }) {
  const routeParams = use(params);
  const quotationId = routeParams?.id;
  const api = useQuotations();
  const { getById, update } = api;
  const router = useRouter();
  const search = useSearchParams();
  const [quote, setQuote] = useState(null);
  const [form, setForm] = useState({ discount_pct: 0, tax_pct: 18, terms_and_conditions: DEFAULT_TERMS });
  const [rows, setRows] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  usePageTitle(quote ? `${quote.quote_number} - Quotations | IndusFlow AI Sales OS` : "Edit Quotation | IndusFlow AI Sales OS");

  function patchForm(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  }

  useEffect(() => {
    if (!quotationId) return;
    void getById(quotationId).then((q) => {
      setQuote(q);
      setForm({
        quote_number: q.display_quote_number || formatQuoteCode(q.quote_number),
        valid_until: toDateInputValue(q.valid_until),
        reference_number: q.reference_number || "",
        subject: q.subject || "",
        project_name: q.project_name || "",
        salesperson_name: q.salesperson_name || q.lead_owner_name || q.created_by_name || "",
        place_of_supply: q.place_of_supply || q.company_state || "",
        gst_treatment: q.gst_treatment || GST_TREATMENTS[0],
        gstin_snapshot: q.gstin_snapshot || q.company_gst_number || "",
        payment_terms: q.payment_terms || "",
        delivery_terms: q.delivery_terms || "",
        delivery_weeks: q.delivery_weeks || "",
        shipping_charges: q.shipping_charges || 0,
        adjustment_amount: q.adjustment_amount || 0,
        tds_amount: q.tds_amount || 0,
        tcs_amount: q.tcs_amount || 0,
        notes: q.notes || "",
        customer_note: q.customer_note || "",
        terms_and_conditions: q.terms_and_conditions || DEFAULT_TERMS,
        contact_id: q.contact_id || q.effective_contact_id || "",
        discount_pct: q.discount_pct || 0,
        tax_pct: q.tax_pct || 18
      });
      const defaultTaxCode = taxCodeFromPct(q.tax_pct);
      setRows((q.line_items || []).map((row) => ({ ...row, tax_code: row.tax_code || defaultTaxCode })));
      if (q.company_id) {
        const token = getStoredToken();
        fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies/${q.company_id}/contacts`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        })
          .then((res) => res.json())
          .then((body) => setContacts((body.data ?? []).filter((item) => item.is_active)))
          .catch(() => setContacts([]));
      }
    });
  }, [getById, quotationId]);

  useEffect(() => {
    if (!quotationId || search.get("apply_ai_line_items") !== "1") return;
    const raw = sessionStorage.getItem(`ai_quote_line_items_${quotationId}`);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;
      setRows(parsed.map((row) => ({
        description: row.description || "",
        part_number: row.description || "",
        quantity: Number(row.estimated_quantity) || 1,
        unit: row.unit || "",
        unit_price: 0,
        discount_pct: 0,
        hsn_code: "",
        notes: row.notes || "",
        tax_code: "gst_18"
      })));
      setDirty(true);
      sessionStorage.removeItem(`ai_quote_line_items_${quotationId}`);
    } catch {}
  }, [quotationId, search]);

  useEffect(() => {
    const t = setInterval(async () => {
      if (!dirty || !quotationId || !canAutosave()) return;
      await update(quotationId, buildUpdatePayload(form, rows));
      setDirty(false);
      setSavedAt(new Date());
    }, 30000);
    return () => clearInterval(t);
  }, [dirty, form, quotationId, rows, update]);

  const indicator = useMemo(() => (dirty ? "Unsaved changes" : savedAt ? `Auto-saved at ${savedAt.toLocaleTimeString()}` : "No pending changes"), [dirty, savedAt]);

  function isPastDate(value) {
    if (!value) return false;
    const normalized = toDateInputValue(value);
    if (!normalized) return false;
    return new Date(normalized) < new Date(new Date().toDateString());
  }

  function canAutosave() {
    return Boolean(form.contact_id && form.valid_until && !isPastDate(form.valid_until) && rows.length && rows.every((row) => String(row.description ?? "").trim() && Number(row.quantity || 0) > 0 && Number(row.unit_price || 0) > 0));
  }

  function validate() {
    const next = {};
    if (!String(form.quote_number ?? "").trim()) next.quote_number = "Quote ID is required";
    if (String(form.quote_number ?? "").trim() && !/^#?QT\d{1,10}$/i.test(String(form.quote_number).trim())) next.quote_number = "Quote ID must be in #QT0001 format";
    if (!form.contact_id) next.contact_id = "Attention to contact is required";
    if (!form.valid_until) next.valid_until = "Valid until is required";
    const normalizedValidUntil = toDateInputValue(form.valid_until);
    if (form.valid_until && !normalizedValidUntil) next.valid_until = "Invalid date format";
    if (form.valid_until && isPastDate(form.valid_until)) next.valid_until = "Valid until cannot be in the past";
    if (!String(form.subject ?? "").trim()) next.subject = "Subject is required";
    if (!String(form.place_of_supply ?? "").trim()) next.place_of_supply = "Place of supply is required";
    if (!rows.length) next.line_items = "At least one line item is required";
    rows.forEach((row, index) => {
      if (!String(row.description ?? "").trim()) next[`description_${index}`] = "Description is required";
      if (Number(row.quantity || 0) <= 0) next[`quantity_${index}`] = "Quantity must be greater than zero";
      if (Number(row.unit_price || 0) <= 0) next[`unit_price_${index}`] = "Unit price must be greater than zero";
    });
    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error("Please fix validation errors before saving");
      return false;
    }
    return true;
  }

  if (!quote) return <DetailPageSkeleton />;

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">Edit Quotation</h1>
      <p className="text-xs text-[var(--text-secondary)]">{indicator}</p>

      <div className="panel space-y-5 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputField label="Company Name">
            <input className="input-ui w-full px-3 py-2" value={quote.company_name ?? "-"} readOnly />
          </InputField>
          <InputField label="Kind Attention" error={errors.contact_id}>
            <select className={`input-ui w-full px-3 py-2 ${errors.contact_id ? "input-error" : ""}`} value={form.contact_id ?? ""} onChange={(e) => patchForm("contact_id", e.target.value)}>
              <option value="">Select Kind Attention *</option>
              {contacts.map((contact) => <option key={contact.id} value={contact.id}>{formatAttentionName(contact)}</option>)}
            </select>
          </InputField>
          <InputField label="Quote ID" error={errors.quote_number}>
            <input className={`input-ui w-full px-3 py-2 ${errors.quote_number ? "input-error" : ""}`} value={form.quote_number ?? ""} onChange={(e) => patchForm("quote_number", e.target.value)} />
          </InputField>
          <InputField label="Creation Date">
            <input className="input-ui w-full px-3 py-2" value={formatDisplayDate(quote.created_at)} readOnly />
          </InputField>
          <InputField label="Reference #">
            <input className="input-ui w-full px-3 py-2" value={form.reference_number} onChange={(e) => patchForm("reference_number", e.target.value)} />
          </InputField>
          <InputField label="Expiry Date" error={errors.valid_until}>
            <input className={`input-ui w-full px-3 py-2 ${errors.valid_until ? "input-error" : ""}`} type="date" value={form.valid_until} onChange={(e) => patchForm("valid_until", e.target.value)} />
          </InputField>
          <div className="md:col-span-2">
            <InputField label="Subject" error={errors.subject}>
              <input className={`input-ui w-full px-3 py-2 ${errors.subject ? "input-error" : ""}`} value={form.subject} onChange={(e) => patchForm("subject", e.target.value)} />
            </InputField>
          </div>
          <InputField label="Project Name">
            <input className="input-ui w-full px-3 py-2" value={form.project_name} onChange={(e) => patchForm("project_name", e.target.value)} />
          </InputField>
          <InputField label="Salesperson">
            <input className="input-ui w-full px-3 py-2" value={form.salesperson_name} onChange={(e) => patchForm("salesperson_name", e.target.value)} />
          </InputField>
          <InputField label="Place of Supply" error={errors.place_of_supply}>
            <input className={`input-ui w-full px-3 py-2 ${errors.place_of_supply ? "input-error" : ""}`} value={form.place_of_supply} onChange={(e) => patchForm("place_of_supply", e.target.value)} />
          </InputField>
          <InputField label="GST Treatment">
            <select className="input-ui w-full px-3 py-2" value={form.gst_treatment} onChange={(e) => patchForm("gst_treatment", e.target.value)}>
              {GST_TREATMENTS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </InputField>
          <InputField label="GSTIN Snapshot">
            <input className="input-ui w-full px-3 py-2" value={form.gstin_snapshot} onChange={(e) => patchForm("gstin_snapshot", e.target.value)} />
          </InputField>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Billing Address</p>
            <p className="text-sm">{quote.billing_address || "Not available in company profile."}</p>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Delivery Address</p>
            <p className="text-sm">{quote.delivery_address || quote.billing_address || "Not available in company profile."}</p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <InputField label="Payment Terms">
            <input className="input-ui w-full px-3 py-2" value={form.payment_terms} onChange={(e) => patchForm("payment_terms", e.target.value)} />
          </InputField>
          <InputField label="Delivery Terms">
            <input className="input-ui w-full px-3 py-2" value={form.delivery_terms} onChange={(e) => patchForm("delivery_terms", e.target.value)} />
          </InputField>
          <InputField label="Delivery Window (weeks)">
            <input className="input-ui w-full px-3 py-2" type="number" min="0" value={form.delivery_weeks} onChange={(e) => patchForm("delivery_weeks", e.target.value)} />
          </InputField>
        </div>

        <div className="grid gap-3">
          <InputField label="Customer RFQ Notes (Reference)">
            <textarea className="input-ui min-h-24 w-full px-3 py-2" value={form.customer_note ?? ""} onChange={(e) => patchForm("customer_note", e.target.value)} />
          </InputField>
        </div>
      </div>

      {errors.line_items ? <p className="text-xs text-[var(--critical)]">{errors.line_items}</p> : null}
      <LineItemsTable
        rows={rows}
        setRows={(next) => { setRows(next); setDirty(true); }}
        discountPct={form.discount_pct}
        shippingCharges={form.shipping_charges}
        adjustmentAmount={form.adjustment_amount}
        tdsAmount={form.tds_amount}
        tcsAmount={form.tcs_amount}
        onSummaryChange={patchForm}
      />
      <div className="panel grid grid-cols-1 gap-3 p-4">
        <InputField label="Commercial Notes">
          <textarea className="input-ui min-h-24 w-full px-3 py-2" value={form.notes} onChange={(e) => patchForm("notes", e.target.value)} />
        </InputField>
        <InputField label="Terms & Conditions">
          <textarea className="input-ui min-h-36 w-full px-3 py-2" value={form.terms_and_conditions} onChange={(e) => patchForm("terms_and_conditions", e.target.value)} />
        </InputField>
      </div>
      <div className="flex gap-2">
        <button disabled={saving} className="btn-primary px-3 py-2 disabled:opacity-60" onClick={async () => { if (!validate()) return; setSaving(true); try { await update(quotationId, buildUpdatePayload(form, rows)); toast.success("Changes saved"); router.push(`/quotations/${quotationId}`); } finally { setSaving(false); } }}>{saving ? "Saving..." : "Save Draft"}</button>
        <button disabled={saving} className="btn-secondary px-3 py-2 disabled:opacity-60" onClick={async () => { if (!validate()) return; setSaving(true); try { await update(quotationId, buildUpdatePayload(form, rows)); toast.success("Changes saved"); router.push(`/quotations/${quotationId}`); } finally { setSaving(false); } }}>{saving ? "Saving..." : "Preview"}</button>
      </div>
    </section>
  );
}
