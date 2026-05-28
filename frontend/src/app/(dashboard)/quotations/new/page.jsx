"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { LineItemsTable } from "@/components/quotations/LineItemsTable";
import { usePageTitle } from "@/hooks/use-page-title";
import { useQuotations } from "@/hooks/use-quotations";
import { useRFQs } from "@/hooks/use-rfqs";
import { useSettings } from "@/hooks/use-settings";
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

function parseRfqItems(scopeDescription) {
  const text = String(scopeDescription ?? "");
  if (!text.includes("RFQ Items:")) return [];
  const section = text.split("RFQ Items:")[1] ?? "";
  const lines = section.split("\n").map((line) => line.trim()).filter(Boolean);
  const items = [];
  for (const line of lines) {
    const cleaned = line.replace(/^\d+\.\s*/, "");
    const parts = cleaned.split("|").map((part) => part?.trim() ?? "").filter(Boolean);
    const namePart = parts[0] ?? "";
    if (!namePart) continue;
    const fields = Object.fromEntries(parts.slice(1).map((part) => {
      const [key, ...rest] = part.split(":");
      return [String(key ?? "").trim().toLowerCase(), rest.join(":").trim()];
    }));
    if (/^(note|notes|remark|remarks)\b/i.test(namePart)) continue;
    items.push({
      item_name: namePart,
      quantity: fields.qty?.trim() || fields.quantity?.trim() || "1",
      unit: fields.unit?.trim() || "",
      rate: fields.rate?.trim() || "",
      hsn_code: fields.hsn?.trim() || "",
      description: fields.description?.trim() || namePart
    });
  }
  return items;
}

function extractAdditionalNotes(scopeDescription) {
  const text = String(scopeDescription ?? "");
  if (!text.includes("RFQ Items:")) return text.trim();
  return text.split("RFQ Items:")[0].trim();
}

function formatDisplayDate(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function formatQuoteDisplay(value) {
  const text = String(value ?? "").trim();
  if (!text) return "#QT0001";
  const match = text.match(/^#?QT(\d+)$/i);
  if (match) return `#QT${String(Number(match[1] || 0)).padStart(4, "0")}`;
  return text.startsWith("#") ? text : `#${text}`;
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

function addDaysToToday(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + Number(days || 0));
  return date.toISOString().slice(0, 10);
}

function buildInitialForm() {
  return {
    valid_until: "",
    reference_number: "",
    subject: "",
    project_name: "",
    salesperson_name: "",
    place_of_supply: "",
    gst_treatment: GST_TREATMENTS[0],
    gstin_snapshot: "",
    shipping_charges: 0,
    adjustment_amount: 0,
    tds_amount: 0,
    tcs_amount: 0,
    payment_terms: "",
    delivery_terms: "",
    delivery_weeks: "",
    notes: "",
    customer_note: "",
    terms_and_conditions: DEFAULT_TERMS,
    contact_id: ""
  };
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

export default function NewQuotationPage() {
  const search = useSearchParams();
  const router = useRouter();
  const api = useQuotations();
  const { create, fetchGlobal } = api;
  const rfqApi = useRFQs();
  const settingsApi = useSettings();
  const { getWorkspace } = settingsApi;
  const rfqId = search.get("rfq_id");
  const sourceQuotationId = search.get("source_quotation_id");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState(buildInitialForm);
  const [rows, setRows] = useState([{ description: "", quantity: 1, unit_price: 0, tax_code: "gst_18" }]);
  const [contacts, setContacts] = useState([]);
  const [rfqMeta, setRfqMeta] = useState(null);
  const [documentTemplates, setDocumentTemplates] = useState([]);
  const [documentPreferences, setDocumentPreferences] = useState(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [billingAddressOverride, setBillingAddressOverride] = useState("");
  const [deliveryAddressOverride, setDeliveryAddressOverride] = useState("");
  const [nextQuoteNumber, setNextQuoteNumber] = useState("QT0001");
  usePageTitle("New Quotation | IndusFlow AI Sales OS");
  const billingAddress = billingAddressOverride || rfqMeta?.billing_address || "";
  const deliveryAddress = deliveryAddressOverride || rfqMeta?.delivery_address || rfqMeta?.billing_address || "";

  function patchForm(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  }

  function isPastDate(value) {
    if (!value) return false;
    return new Date(value) < new Date(new Date().toDateString());
  }

  function canAutosave() {
    return Boolean(rfqId && form.contact_id && form.valid_until && !isPastDate(form.valid_until) && rows.length && rows.every((row) => String(row.description ?? "").trim() && Number(row.quantity || 0) > 0 && Number(row.unit_price || 0) > 0));
  }

  function validate() {
    const next = {};
    if (!form.contact_id) next.contact_id = "Attention to contact is required";
    if (!form.valid_until) next.valid_until = "Valid until is required";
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

  useEffect(() => {
    void getWorkspace().then((workspace) => {
      const preferences = workspace?.documentPreferences ?? {};
      const templates = Array.isArray(workspace?.documentTemplates) ? workspace.documentTemplates.filter((item) => item.document_type === "quotation") : [];
      setDocumentPreferences(preferences);
      setDocumentTemplates(templates);
      setForm((prev) => {
        const base = { ...prev };
        if (!base.valid_until) base.valid_until = addDaysToToday(preferences.quotation_validity_days ?? 30);
        if (!base.gst_treatment || base.gst_treatment === GST_TREATMENTS[0]) base.gst_treatment = preferences.default_gst_treatment || GST_TREATMENTS[0];
        if (!base.payment_terms) base.payment_terms = preferences.default_payment_terms || "";
        if (!base.delivery_terms) base.delivery_terms = preferences.default_delivery_terms || "";
        if (!base.delivery_weeks && preferences.default_delivery_weeks !== undefined && preferences.default_delivery_weeks !== null) base.delivery_weeks = String(preferences.default_delivery_weeks);
        if (!base.notes) base.notes = preferences.default_commercial_notes || "";
        if (!base.customer_note) base.customer_note = preferences.default_customer_note || "";
        if (!base.terms_and_conditions) base.terms_and_conditions = preferences.default_terms_and_conditions || DEFAULT_TERMS;
        return base;
      });
    }).catch(() => {});
  }, [getWorkspace]);

  useEffect(() => {
    if (!rfqId) return;
    void rfqApi.getById(rfqId).then(async (rfq) => {
      setRfqMeta(rfq);
      setBillingAddressOverride("");
      setDeliveryAddressOverride("");
      setForm((prev) => ({
        ...prev,
        contact_id: rfq.contact_id ?? "",
        reference_number: prev.reference_number || rfq.rfq_number || "",
        subject: prev.subject || `${documentPreferences?.default_subject_prefix || "Quotation for"} ${rfq.title || rfq.rfq_number || "customer requirement"}`.trim(),
        project_name: prev.project_name || rfq.title || "",
        customer_note: prev.customer_note || "",
        payment_terms: prev.payment_terms,
        delivery_terms: prev.delivery_terms
      }));
      if (!sourceQuotationId) {
        const rfqItems = parseRfqItems(rfq.scope_description);
        if (rfqItems.length) {
          setRows(rfqItems.map((row) => ({
            description: row.description || row.item_name,
            part_number: "",
            quantity: Number(row.quantity) || 1,
            unit: row.unit || "",
            unit_price: Number(row.rate) || 0,
            discount_pct: 0,
            hsn_code: row.hsn_code || ""
          })));
        }
        const notes = extractAdditionalNotes(rfq.scope_description);
        if (notes) {
          setForm((prev) => ({ ...prev, customer_note: prev.customer_note || notes }));
        }
      }
      if (!rfq.company_id) return;
      const token = getStoredToken();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies/${rfq.company_id}/contacts`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const body = await res.json();
      setContacts((body.data ?? []).filter((item) => item.is_active));

      try {
        const companyRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies/${rfq.company_id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const companyBody = await companyRes.json();
        const company = companyBody?.data ?? null;
        setBillingAddressOverride(company?.billing_address || "");
        setDeliveryAddressOverride(company?.delivery_address || "");
        setForm((prev) => ({
          ...prev,
          place_of_supply: prev.place_of_supply || company?.state || "",
          gstin_snapshot: prev.gstin_snapshot || company?.gst_number || ""
        }));
      } catch {
        setBillingAddressOverride("");
        setDeliveryAddressOverride("");
      }
    }).catch(() => {});
  }, [documentPreferences?.default_subject_prefix, rfqId, rfqApi, sourceQuotationId]);

  function applyTemplate(templateId) {
    const template = documentTemplates.find((item) => item.id === templateId);
    setSelectedTemplateId(templateId);
    if (!template) return;
    setForm((prev) => ({
      ...prev,
      subject: template.subject || prev.subject,
      customer_note: template.customer_note || prev.customer_note,
      notes: template.commercial_notes || prev.notes,
      terms_and_conditions: template.terms_and_conditions || prev.terms_and_conditions,
      payment_terms: template.payment_terms || prev.payment_terms,
      delivery_terms: template.delivery_terms || prev.delivery_terms,
      delivery_weeks: template.delivery_weeks ?? prev.delivery_weeks,
      shipping_charges: template.shipping_charges ?? prev.shipping_charges,
      adjustment_amount: template.adjustment_amount ?? prev.adjustment_amount,
      tds_amount: template.tds_amount ?? prev.tds_amount,
      tcs_amount: template.tcs_amount ?? prev.tcs_amount
    }));
    setDirty(true);
  }

  useEffect(() => {
    if (!rfqId) return;
    if (search.get("apply_ai_line_items") !== "1") return;
    const raw = sessionStorage.getItem(`ai_rfq_line_items_${rfqId}`);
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
        notes: row.notes || ""
      })));
      sessionStorage.removeItem(`ai_rfq_line_items_${rfqId}`);
    } catch {}
  }, [rfqId, search]);

  useEffect(() => {
    if (!rfqId) return;
    void fetchGlobal({})
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        let max = 0;
        for (const row of list) {
          const match = String(row?.quote_number ?? "").match(/^QT(\d+)$/);
          if (!match) continue;
          const value = Number(match[1]);
          if (Number.isFinite(value) && value > max) max = value;
        }
        setNextQuoteNumber(`QT${String(max + 1).padStart(4, "0")}`);
      })
      .catch(() => setNextQuoteNumber("QT0001"));
  }, [fetchGlobal, rfqId]);

  useEffect(() => {
    const t = setInterval(async () => {
      if (!dirty || !canAutosave()) return;
      const saved = await create(rfqId, { ...form, line_items: rows, source_quotation_id: sourceQuotationId || undefined });
      setDirty(false);
      setSavedAt(new Date());
      router.replace(`/quotations/${saved.id}/edit`);
    }, 30000);
    return () => clearInterval(t);
  }, [create, dirty, form, rfqId, router, rows, sourceQuotationId]);

  const indicator = useMemo(() => (dirty ? "Unsaved changes" : savedAt ? `Auto-saved at ${savedAt.toLocaleTimeString()}` : "No pending changes"), [dirty, savedAt]);

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">New Quotation</h1>
      {!rfqId ? <p className="text-sm text-[var(--critical)]">Missing RFQ context. Open this page from an RFQ.</p> : null}
      <p className="text-xs text-[var(--text-secondary)]">{indicator}</p>

      <div className="panel space-y-5 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputField label="Document Template">
            <select className="input-ui w-full px-3 py-2" value={selectedTemplateId} onChange={(e) => applyTemplate(e.target.value)}>
              <option value="">Choose saved template</option>
              {documentTemplates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </InputField>
          <InputField label="Company Name">
            <input className="input-ui w-full px-3 py-2" value={rfqMeta?.company_name ?? "-"} readOnly />
          </InputField>
          <InputField label="Kind Attention" error={errors.contact_id}>
            <select className={`input-ui w-full px-3 py-2 ${errors.contact_id ? "input-error" : ""}`} value={form.contact_id ?? ""} onChange={(e) => patchForm("contact_id", e.target.value)}>
              <option value="">Select Kind Attention *</option>
              {contacts.map((contact) => <option key={contact.id} value={contact.id}>{formatAttentionName(contact)}</option>)}
            </select>
          </InputField>
          <InputField label="Quote ID">
            <input className="input-ui w-full px-3 py-2" value={formatQuoteDisplay(nextQuoteNumber)} readOnly />
          </InputField>
          <InputField label="Creation Date">
            <input className="input-ui w-full px-3 py-2" value={formatDisplayDate(new Date())} readOnly />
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

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Billing Address</p>
            <p className="text-sm">{billingAddress || "Not available in company profile."}</p>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Delivery Address</p>
            <p className="text-sm">{deliveryAddress || "Not available in company profile."}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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

        <div className="grid grid-cols-1 gap-3">
          <InputField label="Customer Notes">
            <textarea className="input-ui min-h-24 w-full px-3 py-2" value={form.customer_note} onChange={(e) => patchForm("customer_note", e.target.value)} />
          </InputField>
        </div>
      </div>

      {errors.line_items ? <p className="text-xs text-[var(--critical)]">{errors.line_items}</p> : null}
      <LineItemsTable
        rows={rows}
        setRows={(next) => { setRows(next); setDirty(true); }}
        shippingCharges={form.shipping_charges}
        adjustmentAmount={form.adjustment_amount}
        discountPct={form.discount_pct}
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
        <button className="btn-primary px-3 py-2 disabled:opacity-60" disabled={!rfqId || saving} onClick={async () => { if (!rfqId || !validate()) return; setSaving(true); try { const saved = await create(rfqId, { ...form, line_items: rows, source_quotation_id: sourceQuotationId || undefined }); toast.success("Quotation saved as draft"); router.push(`/quotations/${saved.id}`); } finally { setSaving(false); } }}>{saving ? "Saving..." : "Save Draft"}</button>
        <button className="btn-secondary px-3 py-2 disabled:opacity-60" disabled={!rfqId || saving} onClick={async () => { if (!rfqId || !validate()) return; setSaving(true); try { const saved = await create(rfqId, { ...form, line_items: rows, source_quotation_id: sourceQuotationId || undefined }); toast.success("Quotation saved as draft"); router.push(`/quotations/${saved.id}`); } finally { setSaving(false); } }}>{saving ? "Saving..." : "Preview"}</button>
      </div>
    </section>
  );
}
