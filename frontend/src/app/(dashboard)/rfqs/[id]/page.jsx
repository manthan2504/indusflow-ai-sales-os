"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { useRFQs } from "@/hooks/use-rfqs";
import { useQuotations } from "@/hooks/use-quotations";
import { useDocuments } from "@/hooks/use-documents";
import { useCompanyContacts } from "@/hooks/use-company-contacts";
import { DocumentUpload } from "@/components/documents/DocumentUpload";
import { DocumentList } from "@/components/documents/DocumentList";
import { ValidityLabel } from "@/components/quotations/validity-label";
import { MarkLostModal } from "@/components/rfqs/MarkLostModal";
import { MarkWonModal } from "@/components/rfqs/MarkWonModal";
import { DetailPageSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { toast } from "sonner";

function inr(v) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v || 0)); }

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
      quantity: fields.qty?.trim() || fields.quantity?.trim() || "-",
      unit: fields.unit?.trim() || "-",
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

function toDateInputValue(value) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function confidenceBadgeClass(confidence) {
  if (confidence === "high") return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  if (confidence === "medium") return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  return "bg-slate-500/15 text-slate-300 border-slate-500/30";
}

function sourceUsedLabel(source) {
  if (source === "website_and_other_details") return "Website + Other Details";
  if (source === "website_only") return "Website Only";
  if (source === "other_details_only") return "Other Details Only";
  return "Basic Data";
}

function cleanRecommendationList(values, fallback = []) {
  const seen = new Set();
  const next = [];
  for (const raw of values ?? []) {
    const value = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!value) continue;
    if (value.length < 4) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(value);
  }
  return next.length ? next : fallback;
}

function statusButtonClass(active, variant = "neutral") {
  if (active && variant === "positive") return "border-emerald-500/40 bg-emerald-500/15 text-emerald-200";
  if (active && variant === "negative") return "border-rose-500/40 bg-rose-500/15 text-rose-200";
  if (active) return "border-sky-500/40 bg-sky-500/15 text-sky-200";
  return "border-[var(--border)] text-[var(--text-secondary)] hover:text-white";
}

export default function RFQDetailPage({ params }) {
  const routeParams = use(params);
  const entityId = routeParams?.id;
  const router = useRouter();
  const { user } = useAuth();
  const rfqApi = useRFQs();
  const quoteApi = useQuotations();
  const contactsApi = useCompanyContacts();
  const documentsApi = useDocuments("rfq", entityId);
  const [rfq, setRfq] = useState(null);
  const [quotes, setQuotes] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editItems, setEditItems] = useState([emptyItem()]);
  const [editNotes, setEditNotes] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);
  const [wonOpen, setWonOpen] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [wonForm, setWonForm] = useState({});
  const [lostForm, setLostForm] = useState({ lost_reason: "price" });
  const [parseLoading, setParseLoading] = useState(false);
  const [parsedItems, setParsedItems] = useState([]);
  const [showParsedModal, setShowParsedModal] = useState(false);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationSummary, setRecommendationSummary] = useState("");
  const [recommendationRequirements, setRecommendationRequirements] = useState(null);
  const [recommendationsGeneratedAt, setRecommendationsGeneratedAt] = useState(null);
  const [recommendationsLoading, setRecommendationsLoading] = useState(true);
  const [recommendationsGenerating, setRecommendationsGenerating] = useState(false);
  const [recommendationsFallback, setRecommendationsFallback] = useState(false);
  const [expandedRecommendationSections, setExpandedRecommendationSections] = useState({});
  const [recommendationsError, setRecommendationsError] = useState("");
  usePageTitle(rfq ? `${rfq.title} - RFQs | IndusFlow AI Sales OS` : "RFQ Detail | IndusFlow AI Sales OS");

  const active = useMemo(() => quotes.filter((q) => q.status !== "superseded").sort((a, b) => Number(b.version) - Number(a.version))[0], [quotes]);
  const rfqItems = useMemo(() => parseRfqItems(rfq?.scope_description), [rfq?.scope_description]);
  const additionalNotes = useMemo(() => extractAdditionalNotes(rfq?.scope_description), [rfq?.scope_description]);
  const toggleRecommendationSection = useCallback((recommendationId, sectionName) => {
    const key = `${recommendationId}:${sectionName}`;
    setExpandedRecommendationSections((current) => ({
      ...current,
      [key]: !current[key]
    }));
  }, []);

  const load = useCallback(async () => {
    if (!entityId) return;
    const [r, q] = await Promise.all([rfqApi.getById(entityId), quoteApi.fetchByRfq(entityId)]);
    setRfq(r);
    setNextStatus(r.status ?? "");
    setEditForm({
      title: r.title ?? "",
      rfq_number: r.rfq_number ?? "",
      received_date: toDateInputValue(r.received_date),
      submission_deadline: toDateInputValue(r.submission_deadline),
      delivery_required_by: toDateInputValue(r.delivery_required_by),
      delivery_location: r.delivery_location ?? "",
      total_estimated_value: r.total_estimated_value ?? "",
      currency: r.currency ?? "INR",
      rfq_document_ref: r.rfq_document_ref ?? "",
      contact_id: r.contact_id ?? ""
    });
    const parsedItems = parseRfqItems(r.scope_description);
    setEditItems(parsedItems.length ? parsedItems : [emptyItem()]);
    setEditNotes(extractAdditionalNotes(r.scope_description));
    setQuotes(q ?? []);
    if (r.company_id) {
      const companyContacts = await contactsApi.list(r.company_id);
      setContacts((companyContacts ?? []).filter((item) => item.is_active));
    }
  }, [contactsApi.list, entityId, quoteApi.fetchByRfq, rfqApi.getById]);

  const loadRecommendations = useCallback(async () => {
    if (!entityId) return;
    setRecommendationsLoading(true);
    setRecommendationsError("");
    try {
      const data = await rfqApi.getVendorRecommendations(entityId);
      setRecommendations(data?.recommendations ?? []);
      setRecommendationSummary(data?.rfq_summary ?? "");
      setRecommendationRequirements(data?.requirements_detected ?? null);
      setRecommendationsGeneratedAt(data?.last_generated_at ?? null);
      setRecommendationsFallback(Boolean(data?.fallback_used));
    } catch (error) {
      if (error?.status === 404) {
        setRecommendations([]);
        setRecommendationSummary("");
        setRecommendationRequirements(null);
        setRecommendationsGeneratedAt(null);
        setRecommendationsFallback(false);
        setRecommendationsError("");
        return;
      }
      setRecommendations([]);
      setRecommendationSummary("");
      setRecommendationRequirements(null);
      setRecommendationsGeneratedAt(null);
      setRecommendationsFallback(false);
      setRecommendationsError(error?.message ?? "Vendor recommendations could not be loaded.");
    } finally {
      setRecommendationsLoading(false);
    }
  }, [entityId, rfqApi.getVendorRecommendations]);

  useEffect(() => {
    void load();
    void loadRecommendations();
    void documentsApi.list();
  }, [documentsApi.list, entityId, load, loadRecommendations]);

  useRefreshOnReturn(async () => {
    if (!entityId) return;
    await Promise.all([load(), loadRecommendations(), documentsApi.list()]);
  }, { enabled: Boolean(entityId) });

  if (!rfq) return <DetailPageSkeleton />;
  const setEditItem = (index, key, value) => setEditItems((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const addEditItem = () => setEditItems((prev) => [...prev, emptyItem()]);
  const removeEditItem = (index) => setEditItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{rfq.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="input-ui px-3 py-2 text-sm"
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value)}
          >
            <option value="received">Received</option>
            <option value="under_review">Under review</option>
            <option value="quoted">Quoted</option>
            <option value="negotiation">Negotiation</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button
            className="btn-ai-secondary px-3 py-2 text-sm"
            disabled={statusSaving || !nextStatus || nextStatus === rfq.status}
            onClick={async () => {
              if (!nextStatus || nextStatus === rfq.status) return;
              if (nextStatus === "won") {
                setWonOpen(true);
                return;
              }
              if (nextStatus === "lost") {
                setLostOpen(true);
                return;
              }
              setStatusSaving(true);
              try {
                await rfqApi.updateStatus(entityId, { status: nextStatus });
                toast.success("RFQ status updated");
                await load();
              } finally {
                setStatusSaving(false);
              }
            }}
          >
            {statusSaving ? "Updating..." : "Change Status"}
          </button>
          <button className="btn-secondary px-3 py-2" onClick={() => setEditing((value) => !value)}>Edit</button>
        </div>
      </div>

      <div className="panel p-4 text-sm"><p>RFQ Ref: {rfq.rfq_number || "-"}</p><p>Customer Contact: {rfq.company_contact_name || rfq.contact_name || "-"}</p><p>Deadline: {rfq.submission_deadline || "-"}</p><p>Value: {inr(rfq.total_estimated_value)}</p></div>

      {rfqItems.length ? (
        <div className="panel p-4 space-y-3">
          <h2 className="font-semibold">Customer Requested Items</h2>
          <div className="overflow-x-auto rounded-md border border-[var(--border)]">
            <table className="min-w-full text-sm">
              <thead className="bg-[var(--background)] text-left">
                <tr>
                  <th className="px-2 py-2">Item</th>
                  <th className="px-2 py-2">Description</th>
                  <th className="px-2 py-2">Qty</th>
                  <th className="px-2 py-2">Unit</th>
                </tr>
              </thead>
              <tbody>
                {rfqItems.map((row, idx) => (
                  <tr key={`rfq-item-${idx}`} className="border-t border-[var(--border)]">
                    <td className="px-2 py-2">{row.item_name}</td>
                    <td className="px-2 py-2">{row.description}</td>
                    <td className="px-2 py-2">{row.quantity}</td>
                    <td className="px-2 py-2">{row.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {additionalNotes ? <p className="text-sm text-[var(--text-secondary)]">{additionalNotes}</p> : null}
        </div>
      ) : null}
      {String(rfq.scope_description ?? "").trim().length > 50 ? (
        <div className="panel p-4">
          <button
            className="btn-secondary px-3 py-2 text-sm"
            disabled={parseLoading}
            onClick={async () => {
              setParseLoading(true);
              try {
                const parsed = await rfqApi.parseScope(entityId);
                setParsedItems((parsed.line_items ?? []).map((row, idx) => ({
                  id: `line-${idx}`,
                  description: row.description ?? "",
                  estimated_quantity: row.estimated_quantity ?? "",
                  unit: row.unit ?? "",
                  notes: row.notes ?? ""
                })));
                setShowParsedModal(true);
              } finally {
                setParseLoading(false);
              }
            }}
          >
            {parseLoading ? "Parsing..." : "AI: Parse into line items"}
          </button>
        </div>
      ) : null}

      {editing ? (
        <div className="panel space-y-3 p-4">
          <div className="grid gap-2 md:grid-cols-3">
            <input className="input-ui px-3 py-2 text-sm md:col-span-2" placeholder="RFQ title" value={editForm.title ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" placeholder="Customer RFQ reference" value={editForm.rfq_number ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, rfq_number: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" type="date" value={editForm.received_date ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, received_date: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" type="date" value={editForm.submission_deadline ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, submission_deadline: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" type="date" value={editForm.delivery_required_by ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, delivery_required_by: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" placeholder="Delivery location" value={editForm.delivery_location ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, delivery_location: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" placeholder="Estimated value" type="number" min="0" value={editForm.total_estimated_value ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, total_estimated_value: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm" placeholder="Currency" value={editForm.currency ?? "INR"} onChange={(e) => setEditForm((p) => ({ ...p, currency: e.target.value }))} />
            <input className="input-ui px-3 py-2 text-sm md:col-span-2" placeholder="RFQ document reference" value={editForm.rfq_document_ref ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, rfq_document_ref: e.target.value }))} />
          </div>
          <select className="input-ui px-3 py-2 text-sm" value={editForm.contact_id ?? ""} onChange={(e) => setEditForm((p) => ({ ...p, contact_id: e.target.value || null }))}>
            <option value="">Customer contact (optional)</option>
            {contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} - {contact.email}</option>)}
          </select>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Customer Requested Items</h3>
              <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={addEditItem}>+ Add row</button>
            </div>
            <div className="overflow-x-auto rounded-md border border-[var(--border)]">
              <table className="min-w-full text-sm">
                <thead className="bg-[var(--background)] text-left">
                  <tr>
                    <th className="px-2 py-2">Item</th>
                    <th className="px-2 py-2">Description</th>
                    <th className="px-2 py-2">Qty</th>
                    <th className="px-2 py-2">Unit</th>
                    <th className="px-2 py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {editItems.map((row, idx) => (
                    <tr key={`edit-item-${idx}`} className="border-t border-[var(--border)]">
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.item_name} onChange={(e) => setEditItem(idx, "item_name", e.target.value)} /></td>
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.description} onChange={(e) => setEditItem(idx, "description", e.target.value)} /></td>
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.quantity} onChange={(e) => setEditItem(idx, "quantity", e.target.value)} /></td>
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1.5 text-sm" value={row.unit} onChange={(e) => setEditItem(idx, "unit", e.target.value)} /></td>
                      <td className="px-2 py-2"><button type="button" className="text-xs text-[var(--critical)]" onClick={() => removeEditItem(idx)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <textarea className="input-ui min-h-20 px-3 py-2 text-sm" placeholder="Additional notes / terms" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          <div className="flex gap-2">
          <button
            className="btn-ai px-3 py-2 text-sm"
              onClick={async () => {
                const cleanItems = editItems.filter((row) => row.item_name?.trim() || row.description?.trim() || row.quantity?.toString().trim() || row.unit?.trim());
                const payload = {
                  ...editForm,
                  contact_id: editForm.contact_id || null,
                  submission_deadline: editForm.submission_deadline ? toDateInputValue(editForm.submission_deadline) : null,
                  delivery_required_by: editForm.delivery_required_by ? toDateInputValue(editForm.delivery_required_by) : null,
                  delivery_location: editForm.delivery_location || null,
                  total_estimated_value: editForm.total_estimated_value === "" ? null : Number(editForm.total_estimated_value),
                  rfq_document_ref: editForm.rfq_document_ref || null,
                  scope_description: buildScopeDescription(editNotes, cleanItems)
                };
                if (editForm.received_date) {
                  payload.received_date = toDateInputValue(editForm.received_date);
                } else {
                  delete payload.received_date;
                }
                await rfqApi.update(entityId, {
                  ...payload
                });
                toast.success("RFQ updated");
                setEditing(false);
                await load();
              }}
            >
              Save
            </button>
            <button className="btn-secondary px-3 py-2 text-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : null}

      <div className="panel p-4 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1">
            <h2 className="font-semibold">Recommended Vendors</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Recommendation-only intelligence based on this RFQ, vendor website signals, and manually maintained vendor details.
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {recommendationsGeneratedAt ? `Last generated: ${formatDateTime(recommendationsGeneratedAt)}` : "No vendor recommendations generated yet."}
            </p>
            {recommendationsFallback ? (
              <p className="text-xs text-amber-300">
                Showing deterministic fallback ranking because AI ranking was unavailable for the latest run.
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="btn-primary px-3 py-2 text-sm"
            disabled={recommendationsGenerating}
            onClick={async () => {
              setRecommendationsGenerating(true);
              setRecommendationsError("");
              try {
                const data = await rfqApi.recommendVendors(entityId);
                setRecommendations(data?.recommendations ?? []);
                setRecommendationSummary(data?.rfq_summary ?? "");
                setRecommendationRequirements(data?.requirements_detected ?? null);
                setRecommendationsGeneratedAt(data?.last_generated_at ?? new Date().toISOString());
                setRecommendationsFallback(Boolean(data?.fallback_used));
                toast.success("Vendor recommendations generated");
              } catch (error) {
                setRecommendationsError(error?.message ?? "Failed to generate vendor recommendations");
                toast.error(error?.message ?? "Failed to generate vendor recommendations");
              } finally {
                setRecommendationsGenerating(false);
              }
            }}
          >
            {recommendationsGenerating ? "Analyzing RFQ and vendor capabilities..." : "Generate Recommendations"}
          </button>
        </div>

        {recommendationSummary ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--background)]/60 p-4">
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Requirement Summary</p>
            <p className="mt-2 text-sm leading-6">{recommendationSummary}</p>
            {recommendationRequirements ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {Array.from(new Set([
                  ...(recommendationRequirements.products ?? []),
                  ...(recommendationRequirements.category ?? []),
                  ...(recommendationRequirements.process ?? []),
                  ...(recommendationRequirements.machine_type ?? []),
                  ...(recommendationRequirements.materials ?? []),
                  ...(recommendationRequirements.technical_keywords ?? [])
                ].filter(Boolean).map((value) => String(value).trim().toLowerCase()))).slice(0, 16).map((keyword, index) => (
                  <span key={`${keyword}-${index}`} className="rounded-full border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-secondary)]">
                    {keyword}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {recommendationsError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            {recommendationsError}
          </div>
        ) : null}

        {recommendationsLoading ? (
          <div className="rounded-[20px] border border-[color:color-mix(in_srgb,var(--accent-blue)_14%,var(--glass-border)_86%)] bg-[color:color-mix(in_srgb,var(--glass-bg)_90%,rgba(61,142,245,0.05)_10%)] p-4 text-sm text-[var(--text-secondary)]">
            Loading vendor recommendations...
          </div>
        ) : recommendations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-sm text-[var(--text-secondary)]">
            {recommendationsGeneratedAt
              ? "No suitable vendor recommendations were found for this RFQ."
              : "No vendor recommendations generated yet."}
          </div>
        ) : (
          <div className="grid gap-4">
            {recommendations.map((recommendation, index) => {
              const recommendationKey = recommendation.id ?? recommendation.vendor_id ?? `recommendation-${index}`;
              const rawMatchReasons = cleanRecommendationList(recommendation.match_reasons);
              const rawMissingInfo = cleanRecommendationList(recommendation.missing_info);
              const rawRecommendedProducts = cleanRecommendationList(recommendation.recommended_products);
              const rawRiskFlags = cleanRecommendationList(recommendation.risk_flags);
              const matchReasons = rawMatchReasons.length ? rawMatchReasons : ["No specific reasons captured."];
              const missingInfo = rawMissingInfo.length ? rawMissingInfo : ["No major gaps flagged."];
              const recommendedProducts = rawRecommendedProducts.length ? rawRecommendedProducts : ["No product categories captured."];
              const riskFlags = rawRiskFlags.length ? rawRiskFlags : ["No major risk flags captured."];
              const isSectionOpen = (sectionName) => Boolean(expandedRecommendationSections[`${recommendationKey}:${sectionName}`]);
              return (
                <article key={recommendation.id} className="rounded-2xl border border-[var(--border)] bg-[var(--background)]/60 p-4">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-secondary)]">Rank #{index + 1}</span>
                        <span className={`rounded-full border px-2 py-1 text-xs ${confidenceBadgeClass(recommendation.confidence_label)}`}>
                          {String(recommendation.confidence_label ?? "low").toUpperCase()} Confidence
                        </span>
                        <span className="rounded-full border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-secondary)]">
                          {sourceUsedLabel(recommendation.source_used)}
                        </span>
                        <span className={`rounded-full border px-2 py-1 text-xs ${statusButtonClass(recommendation.status === "shortlisted" ? true : recommendation.status === "ignored", recommendation.status === "shortlisted" ? "positive" : recommendation.status === "ignored" ? "negative" : "neutral")}`}>
                          {recommendation.status === "shortlisted" ? "Shortlisted" : recommendation.status === "ignored" ? "Ignored" : "Suggested"}
                        </span>
                      </div>
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                          <Link href={`/vendors/${recommendation.vendor_id}`} className="text-lg font-semibold hover:underline">
                            {recommendation.vendor_name}
                          </Link>
                          {recommendation.vendor_address ? (
                            <p className="mt-1 text-sm text-[var(--text-secondary)]">{recommendation.vendor_address}</p>
                          ) : null}
                        </div>
                        <div className="w-full rounded-2xl border border-sky-500/20 bg-sky-500/8 px-4 py-3 lg:w-auto lg:min-w-[120px]">
                          <p className="text-[11px] uppercase tracking-[0.18em] text-sky-200/70">AI Match Score</p>
                          <p className="mt-1 text-2xl font-semibold text-sky-100">{recommendation.score}</p>
                        </div>
                      </div>
                      {recommendation.ai_summary ? (
                        <p className="text-sm leading-6 text-[var(--text-secondary)]">{recommendation.ai_summary}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/vendors/${recommendation.vendor_id}`} className="btn-secondary px-3 py-2 text-sm">View Vendor</Link>
                      <button
                        type="button"
                        className="btn-ai-secondary px-3 py-2 text-sm"
                        disabled={recommendationsGenerating}
                        onClick={async () => {
                          try {
                            const updated = await rfqApi.updateVendorRecommendationStatus(entityId, recommendation.id, {
                              status: "shortlisted",
                              user_note: recommendation.user_note ?? null
                            });
                            setRecommendations((current) => current.map((item) => item.id === recommendation.id ? { ...item, ...updated } : item));
                            toast.success("Vendor added to shortlist");
                          } catch (error) {
                            toast.error(error?.message ?? "Failed to update recommendation");
                          }
                        }}
                      >
                        Add to Shortlist
                      </button>
                      <button
                        type="button"
                        className="btn-ai-secondary px-3 py-2 text-sm"
                        disabled={recommendationsGenerating}
                        onClick={async () => {
                          try {
                            const updated = await rfqApi.updateVendorRecommendationStatus(entityId, recommendation.id, {
                              status: "ignored",
                              user_note: recommendation.user_note ?? null
                            });
                            setRecommendations((current) => current.map((item) => item.id === recommendation.id ? { ...item, ...updated } : item));
                            toast.success("Vendor marked as not suitable");
                          } catch (error) {
                            toast.error(error?.message ?? "Failed to update recommendation");
                          }
                        }}
                      >
                        Ignore / Not Suitable
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--background)]/40 p-3">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium"
                        onClick={() => toggleRecommendationSection(recommendationKey, "match-reasons")}
                      >
                        <span>
                        Match Reasons
                        <span className="ml-2 text-xs text-[var(--text-secondary)]">({rawMatchReasons.length})</span>
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">{isSectionOpen("match-reasons") ? "Hide" : "Show"}</span>
                      </button>
                      {isSectionOpen("match-reasons") ? (
                      <ul className="mt-3 space-y-2 border-t border-[var(--border)] pt-3 text-sm text-[var(--text-secondary)]">
                        {matchReasons.map((reason, reasonIndex) => (
                          <li key={`reason-${recommendation.id}-${reasonIndex}`}>• {reason}</li>
                        ))}
                      </ul>
                      ) : null}
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--background)]/40 p-3">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium"
                        onClick={() => toggleRecommendationSection(recommendationKey, "missing-info")}
                      >
                        <span>
                        Missing Info
                        <span className="ml-2 text-xs text-[var(--text-secondary)]">({rawMissingInfo.length})</span>
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">{isSectionOpen("missing-info") ? "Hide" : "Show"}</span>
                      </button>
                      {isSectionOpen("missing-info") ? (
                      <ul className="mt-3 space-y-2 border-t border-[var(--border)] pt-3 text-sm text-[var(--text-secondary)]">
                        {missingInfo.map((reason, reasonIndex) => (
                          <li key={`missing-${recommendation.id}-${reasonIndex}`}>• {reason}</li>
                        ))}
                      </ul>
                      ) : null}
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--background)]/40 p-3">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium"
                        onClick={() => toggleRecommendationSection(recommendationKey, "products")}
                      >
                        <span>
                        Recommended Products / Categories
                        <span className="ml-2 text-xs text-[var(--text-secondary)]">({rawRecommendedProducts.length})</span>
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">{isSectionOpen("products") ? "Hide" : "Show"}</span>
                      </button>
                      {isSectionOpen("products") ? (
                      <ul className="mt-3 space-y-2 border-t border-[var(--border)] pt-3 text-sm text-[var(--text-secondary)]">
                        {recommendedProducts.map((reason, reasonIndex) => (
                          <li key={`product-${recommendation.id}-${reasonIndex}`}>• {reason}</li>
                        ))}
                      </ul>
                      ) : null}
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--background)]/40 p-3">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium"
                        onClick={() => toggleRecommendationSection(recommendationKey, "risk-flags")}
                      >
                        <span>
                        Risk Flags
                        <span className="ml-2 text-xs text-[var(--text-secondary)]">({rawRiskFlags.length})</span>
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">{isSectionOpen("risk-flags") ? "Hide" : "Show"}</span>
                      </button>
                      {isSectionOpen("risk-flags") ? (
                      <ul className="mt-3 space-y-2 border-t border-[var(--border)] pt-3 text-sm text-[var(--text-secondary)]">
                        {riskFlags.map((reason, reasonIndex) => (
                          <li key={`risk-${recommendation.id}-${reasonIndex}`}>• {reason}</li>
                        ))}
                      </ul>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel p-4 space-y-3">
        <h2 className="font-semibold">Documents ({documentsApi.items.length})</h2>
        <DocumentUpload disabled={documentsApi.loading} blocked={documentsApi.items.length >= 20} onUpload={documentsApi.upload} />
        {documentsApi.items.length >= 15 ? <p className="text-xs text-yellow-500">Warning: This entity already has {documentsApi.items.length} documents.</p> : null}
        <DocumentList items={documentsApi.items} currentUserId={user?.id} currentUserRole={user?.role} onDownload={documentsApi.download} onDelete={documentsApi.remove} />
      </div>

      <div className="panel p-4">
        <h2 className="font-semibold">Active Quotation</h2>
        {active ? (
          <div className="mt-2 flex items-center justify-between">
            <div>
              <p className="font-medium">{active.quote_number} Rev{active.version}</p>
              <p className="text-sm text-[var(--text-secondary)]">{inr(active.total_amount)} • {active.effective_status || active.status} • valid till {active.valid_until}</p>
              <ValidityLabel quotation={active} />
            </div>
            <div className="flex gap-2">
              <Link href={`/quotations/${active.id}`} className="btn-secondary px-3 py-2">Open</Link>
              <button className="btn-secondary px-3 py-2" onClick={async () => { const duplicated = await quoteApi.duplicate(active.id); toast.success(`Quotation duplicated - new draft created as ${duplicated.quote_number}`); router.push(`/quotations/${duplicated.id}/edit`); }}>Duplicate</button>
              <Link href={`/quotations/new?rfq_id=${rfq.id}&source_quotation_id=${active.id}`} className="btn-primary px-3 py-2">Create Revision</Link>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-center justify-between">
            <p className="text-sm text-[var(--text-secondary)]">No quotations yet.</p>
            <Link href={`/quotations/new?rfq_id=${rfq.id}`} className="btn-primary px-3 py-2 text-sm">Create Quotation</Link>
          </div>
        )}
      </div>

      <details className="panel p-4">
        <summary className="cursor-pointer font-semibold">Quotation Version History</summary>
        <div className="mt-3 space-y-2">
          {quotes.map((q) => <div key={q.id} className="flex items-center justify-between gap-2 text-sm"><Link href={`/quotations/${q.id}`}>{q.quote_number} Rev{q.version}</Link><ValidityLabel quotation={q} /><span>{inr(q.total_amount)} • {q.effective_status || q.status}</span><button className="btn-secondary px-2 py-1 text-xs" onClick={async () => { const duplicated = await quoteApi.duplicate(q.id); toast.success(`Quotation duplicated - new draft created as ${duplicated.quote_number}`); router.push(`/quotations/${duplicated.id}/edit`); }}>Duplicate</button></div>)}
        </div>
      </details>

      <MarkWonModal open={wonOpen} form={wonForm} setForm={setWonForm} onClose={() => setWonOpen(false)} onSubmit={async () => { await rfqApi.updateStatus(entityId, { status: "won", ...wonForm }); setWonOpen(false); toast.success("RFQ marked as won"); await load(); }} />
      <MarkLostModal open={lostOpen} form={lostForm} setForm={setLostForm} warningLine="This will close the deal. You can reopen it later if needed." onClose={() => setLostOpen(false)} onSubmit={async () => { await rfqApi.updateStatus(entityId, { status: "lost", lost_reason: `${lostForm.lost_reason}${lostForm.lost_reason_note ? `: ${lostForm.lost_reason_note}` : ""}` }); setLostOpen(false); toast.success("RFQ marked as lost"); await load(); }} />
      {showParsedModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="panel max-h-[80vh] w-full max-w-4xl overflow-auto p-4">
            <h3 className="text-base font-semibold">Parsed line items - review before using.</h3>
            <div className="mt-3 overflow-x-auto rounded-md border border-[var(--border)]">
              <table className="min-w-full text-sm">
                <thead><tr><th className="px-2 py-2">Description</th><th className="px-2 py-2">Quantity</th><th className="px-2 py-2">Unit</th><th className="px-2 py-2">Notes</th></tr></thead>
                <tbody>
                  {parsedItems.map((row, idx) => (
                    <tr key={row.id} className="border-t border-[var(--border)]">
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1 text-sm" value={row.description} onChange={(e) => setParsedItems((prev) => prev.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))} /></td>
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1 text-sm" value={row.estimated_quantity} onChange={(e) => setParsedItems((prev) => prev.map((r, i) => i === idx ? { ...r, estimated_quantity: e.target.value } : r))} /></td>
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1 text-sm" value={row.unit} onChange={(e) => setParsedItems((prev) => prev.map((r, i) => i === idx ? { ...r, unit: e.target.value } : r))} /></td>
                      <td className="px-2 py-2"><input className="input-ui w-full px-2 py-1 text-sm" value={row.notes} onChange={(e) => setParsedItems((prev) => prev.map((r, i) => i === idx ? { ...r, notes: e.target.value } : r))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                className="btn-primary px-3 py-2 text-sm"
                onClick={async () => {
                  const cleaned = parsedItems.filter((row) => String(row.description ?? "").trim());
                  const draftQuote = quotes.find((q) => q.status === "draft");
                  if (draftQuote) {
                    const fullDraft = await quoteApi.getById(draftQuote.id);
                    if ((fullDraft.line_items ?? []).length > 0) {
                      const confirmed = window.confirm(`Replace existing line items in ${draftQuote.quote_number}?`);
                      if (!confirmed) return;
                    }
                    sessionStorage.setItem(`ai_quote_line_items_${draftQuote.id}`, JSON.stringify(cleaned));
                    router.push(`/quotations/${draftQuote.id}/edit?apply_ai_line_items=1`);
                    return;
                  }
                  sessionStorage.setItem(`ai_rfq_line_items_${rfq.id}`, JSON.stringify(cleaned));
                  router.push(`/quotations/new?rfq_id=${rfq.id}&apply_ai_line_items=1`);
                }}
              >
                Use these line items
              </button>
              <button className="btn-secondary px-3 py-2 text-sm" onClick={() => setShowParsedModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
