"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useQuotations } from "@/hooks/use-quotations";
import { usePaymentsReceived } from "@/hooks/use-payments-received";
import { useDocuments } from "@/hooks/use-documents";
import { getStoredToken } from "@/lib/auth-storage";
import { DocumentUpload } from "@/components/documents/DocumentUpload";
import { DocumentList } from "@/components/documents/DocumentList";
import { MarkSentModal } from "@/components/quotations/MarkSentModal";
import { ValidityLabel } from "@/components/quotations/validity-label";
import { DetailPageSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { toast } from "sonner";

function inr(v) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v || 0)); }
function getApiBaseUrl() { return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"; }
function formatDisplayDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}
function formatQuoteDisplay(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return "-";
  const invMatch = value.match(/^#?INV(\d+)$/i);
  if (invMatch) return `#INV${String(Number(invMatch[1] || 0)).padStart(4, "0")}`;
  const qtMatch = value.match(/^#?QT(\d+)$/i);
  if (qtMatch) return `#QT${String(Number(qtMatch[1] || 0)).padStart(4, "0")}`;
  const legacyMatch = value.match(/(?:ENCON|INDUSFLOW)-\d{4}-(\d{1,})/i);
  if (legacyMatch) return `#QT${String(Number(legacyMatch[1] || 0)).padStart(4, "0")}`;
  return value.startsWith("#") ? value : `#${value}`;
}

function safeText(value, fallback = "-") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function shouldShowAmount(value) {
  return Math.abs(Number(value || 0)) > 0.0001;
}

function canApproveQuotation(user) {
  const role = String(user?.role ?? "").toLowerCase();
  const designation = String(user?.designation ?? "").trim().toLowerCase();
  return ["admin", "manager"].includes(role) || ["md", "managing director"].includes(designation);
}

function taxLabelFromPct(pct) {
  const value = Number(pct ?? 18);
  if (!Number.isFinite(value)) return "GST18 [18%]";
  if (value === 0) return "Non-Taxable";
  if (value === 5) return "GST5 [5%]";
  if (value === 12) return "GST12 [12%]";
  if (value === 18) return "GST18 [18%]";
  if (value === 28) return "GST28 [28%]";
  return `GST${value} [${value}%]`;
}

function taxPctFromCode(code) {
  switch (String(code ?? "").toLowerCase()) {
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
      return null;
  }
}

export default function QuotationPreviewPage({ params }) {
  const routeParams = use(params);
  const entityId = routeParams?.id;
  const router = useRouter();
  const { user } = useAuth();
  const isAccountant = user?.role === "accountant";
  const api = useQuotations();
  const [quote, setQuote] = useState(null);
  const [versions, setVersions] = useState([]);
  const [sentOpen, setSentOpen] = useState(false);
  const [sentToEmail, setSentToEmail] = useState("");
  const [outcome, setOutcome] = useState(null);
  const [outcomeForm, setOutcomeForm] = useState({ acceptance_note: "", po_reference: "", rejection_reason: "" });
  const [copied, setCopied] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailDrafting, setEmailDrafting] = useState(false);
  const [emailForm, setEmailForm] = useState({ mode: "reply_thread", to_email: "", cc_email: "", bcc_email: "", subject: "", body: "", instruction: "" });
  const [approvalComment, setApprovalComment] = useState("");
  const [negotiationForm, setNegotiationForm] = useState({ customer_objections: "", internal_negotiation_note: "" });
  const [comparison, setComparison] = useState(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [nextAction, setNextAction] = useState(null);
  const [nextActionLoading, setNextActionLoading] = useState(false);
  const [invoiceFinanceForm, setInvoiceFinanceForm] = useState({ due_date: "", payment_status: "unpaid", amount_received: 0, payment_reference: "" });
  const [invoicePayments, setInvoicePayments] = useState([]);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ payment_date: "", amount: "", payment_mode: "bank_transfer", deposit_to: "Primary Bank", reference_number: "", notes: "", tax_deducted_amount: "0" });
  const documentsApi = useDocuments("quotation", entityId);
  const paymentsApi = usePaymentsReceived();
  const listPaymentsReceived = paymentsApi.list;
  const getPaymentReceivedById = paymentsApi.getById;
  const createPaymentReceived = paymentsApi.create;
  const updatePaymentReceived = paymentsApi.update;
  const removePaymentReceived = paymentsApi.remove;
  usePageTitle(quote ? `${quote.quote_number} - Quotations | IndusFlow AI Sales OS` : "Quotation Preview | IndusFlow AI Sales OS");
  const workflowApproval = quote?.workflow_automation;
  const approvalRequired = Boolean(workflowApproval?.approval_required);
  const approved = Boolean(workflowApproval?.approved);
  const canManageApproval = canApproveQuotation(user);
  const totalsRows = [
    { label: "Subtotal", value: quote?.subtotal, tone: "default" },
    { label: "Discount", value: quote?.discount_amount, tone: "muted", show: shouldShowAmount(quote?.discount_amount) },
    { label: "Tax Amount", value: quote?.tax_amount, tone: "default" },
    { label: "CGST", value: quote?.cgst_amount, tone: "muted", show: shouldShowAmount(quote?.cgst_amount) },
    { label: "SGST", value: quote?.sgst_amount, tone: "muted", show: shouldShowAmount(quote?.sgst_amount) },
    { label: "IGST", value: quote?.igst_amount, tone: "muted", show: shouldShowAmount(quote?.igst_amount) },
    { label: "Shipping / Freight", value: quote?.shipping_charges, tone: "muted", show: shouldShowAmount(quote?.shipping_charges) },
    { label: "Adjustment", value: quote?.adjustment_amount, tone: "muted", show: shouldShowAmount(quote?.adjustment_amount) },
    { label: "TDS", value: quote?.tds_amount, tone: "muted", show: shouldShowAmount(quote?.tds_amount) },
    { label: "TCS", value: quote?.tcs_amount, tone: "muted", show: shouldShowAmount(quote?.tcs_amount) }
  ].filter((row) => row.show !== false);

  const load = useCallback(async () => {
    if (!entityId) return;
    const q = await api.getById(entityId);
    setQuote(q);
    setApprovalComment(q.approval_comment || "");
    setNegotiationForm({
      customer_objections: q.customer_objections || "",
      internal_negotiation_note: q.internal_negotiation_note || ""
    });
    setInvoiceFinanceForm({
      due_date: q.due_date ? String(q.due_date).slice(0, 10) : "",
      payment_status: q.payment_status || "unpaid",
      amount_received: q.amount_received || 0,
      payment_reference: q.payment_reference || ""
    });
    if (q.document_type === "invoice") {
      setInvoicePayments(await listPaymentsReceived({ invoice_id: entityId }));
    } else {
      setInvoicePayments([]);
    }
    setSentToEmail(q.sent_to_email || q.company_contact_email || q.contact_email || "");
    setEmailForm((prev) => ({
      ...prev,
      mode: q.source_provider_message_id ? "reply_thread" : "new_email",
      to_email: q.source_sender_email || q.company_contact_email || q.contact_email || "",
      cc_email: q.source_provider_message_id ? (q.source_cc_recipients || "") : "",
      bcc_email: q.source_provider_message_id ? (q.source_bcc_recipients || "") : "",
      subject: `Re: ${q.rfq_title || q.lead_title || q.quote_number}`,
      body: `Hello,\n\nWe are sharing our ${q.document_type === "invoice" ? "tax invoice" : "quotation"} for your mentioned requirement.\nPlease review and let us know if any clarification is needed.\n\nRegards,\nIndusFlow Team`
    }));
    const list = await api.fetchByRfq(q.rfq_id);
    setVersions(list);
    if (q.version > 1) {
      setComparisonLoading(true);
      try {
        setComparison(await api.getRevisionComparison(entityId));
      } catch {
        setComparison(null);
      } finally {
        setComparisonLoading(false);
      }
    } else {
      setComparison(null);
    }
    if (["sent", "under_negotiation"].includes(q.status)) {
      setNextActionLoading(true);
      try {
        setNextAction(await api.getNextBestAction(entityId));
      } catch {
        setNextAction(null);
      } finally {
        setNextActionLoading(false);
      }
    } else {
      setNextAction(null);
    }
  }, [api.fetchByRfq, api.getById, api.getNextBestAction, api.getRevisionComparison, entityId, listPaymentsReceived]);

  function openPaymentModal(payment = null) {
    setEditingPayment(payment);
    if (payment) {
      const allocation = payment.allocations?.find((item) => item.invoice_id === quote?.id);
      setPaymentForm({
        payment_date: payment.payment_date ? String(payment.payment_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
        amount: String(allocation?.applied_amount ?? payment.amount ?? ""),
        payment_mode: payment.payment_mode || "bank_transfer",
        deposit_to: payment.deposit_to || "Primary Bank",
        reference_number: payment.reference_number || "",
        notes: payment.notes || "",
        tax_deducted_amount: String(payment.tax_deducted_amount || 0)
      });
      setPaymentModalOpen(true);
      return;
    }
    const outstanding = Math.max(0, Number(quote?.total_amount || 0) - Number(quote?.amount_received || 0));
    setPaymentForm({
      payment_date: new Date().toISOString().slice(0, 10),
      amount: outstanding ? Number(outstanding).toFixed(2) : "",
      payment_mode: "bank_transfer",
      deposit_to: "Primary Bank",
      reference_number: "",
      notes: "",
      tax_deducted_amount: "0"
    });
    setPaymentModalOpen(true);
  }

  async function downloadPdf() {
    const token = getStoredToken();
    const res = await fetch(`${getApiBaseUrl()}/api/quotations/${entityId}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      throw new Error("Failed to download PDF");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${formatQuoteDisplay(quote?.quote_number || "quotation")}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function openPdfPreview() {
    const token = getStoredToken();
    const res = await fetch(`${getApiBaseUrl()}/api/quotations/${entityId}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error("Failed to open PDF");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  useEffect(() => {
    void load();
    void documentsApi.list();
  }, [documentsApi.list, entityId, load]);

  useRefreshOnReturn(async () => {
    if (!entityId) return;
    await Promise.all([load(), documentsApi.list()]);
  }, { enabled: Boolean(entityId) });

  if (!quote) return <DetailPageSkeleton />;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-semibold">{quote.document_type === "invoice" ? "Invoice Preview" : "Quotation Preview"}</h1><div className="mt-1 flex items-center gap-2"><p className="text-[22px] font-medium">{formatQuoteDisplay(quote.quote_number)} Rev{quote.version}</p><button className="btn-secondary px-2 py-1 text-xs" title={copied ? "Copied" : "Copy quote number"} onClick={async () => { await navigator.clipboard?.writeText(formatQuoteDisplay(quote.quote_number)); setCopied(true); setTimeout(() => setCopied(false), 1200); }}><svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="10" height="10" rx="2" /><path d="M5 15V5h10" /></svg></button></div><ValidityLabel quotation={quote} /></div><div className="flex flex-wrap gap-2">{quote.document_type !== "invoice" && quote.status === "draft" ? <Link href={`/quotations/${quote.id}/edit`} className="btn-secondary px-3 py-2">Edit</Link> : null}{quote.document_type !== "invoice" ? <button className="btn-secondary px-3 py-2" onClick={async () => { const duplicated = await api.duplicate(quote.id); toast.success(`Quotation duplicated - new draft created as ${formatQuoteDisplay(duplicated.quote_number)}`); router.push(`/quotations/${duplicated.id}/edit`); }}>Duplicate</button> : null}{quote.document_type !== "invoice" && ["sent", "under_negotiation"].includes(quote.status) ? <button className="btn-secondary px-3 py-2" onClick={async () => { await api.createRevision(quote.id, { revision_note: "Customer requested changes" }); await load(); }}>Create Revision</button> : null}{quote.document_type !== "invoice" && ["sent", "under_negotiation"].includes(quote.status) ? <button className="btn-secondary px-3 py-2" onClick={() => { setOutcome("accepted"); setOutcomeForm({ acceptance_note: "", po_reference: "", rejection_reason: "" }); }}>Mark Accepted</button> : null}{quote.document_type !== "invoice" && ["sent", "under_negotiation"].includes(quote.status) ? <button className="btn-secondary px-3 py-2" onClick={() => { setOutcome("rejected"); setOutcomeForm({ acceptance_note: "", po_reference: "", rejection_reason: "" }); }}>Mark Rejected</button> : null}<button className="btn-secondary px-3 py-2" onClick={async () => { try { await downloadPdf(); } catch { toast.error("Failed to download PDF"); } }}>Download PDF</button>{approvalRequired && quote.document_type !== "invoice" && quote.status === "draft" && canManageApproval && !approved ? <button className="btn-secondary px-3 py-2" onClick={async () => { try { await api.updateApproval(quote.id, { approved: true, approval_comment: approvalComment || null }); toast.success("Quotation approved"); await load(); } catch (err) { toast.error(err?.message ?? "Failed to approve quotation"); } }}>Approve Quote</button> : null}{approvalRequired && quote.document_type !== "invoice" && quote.status === "draft" && canManageApproval && approved ? <button className="btn-secondary px-3 py-2" onClick={async () => { try { await api.updateApproval(quote.id, { approved: false }); toast.success("Quotation approval removed"); await load(); } catch (err) { toast.error(err?.message ?? "Failed to update approval"); } }}>Remove Approval</button> : null}{quote.document_type !== "invoice" && quote.status === "draft" ? <button className="btn-primary px-3 py-2" onClick={() => setSentOpen(true)} disabled={approvalRequired && !approved} title={approvalRequired && !approved ? "Approve this quotation first to enable sending." : "Send quotation"}>Mark as Sent</button> : null}</div></div>
      {approvalRequired ? <div className="panel p-4"><p className="text-sm font-medium">{approved ? `Manager approval recorded${quote.approved_by_name ? ` by ${quote.approved_by_name}` : ""}.` : `Manager approval is required before this quotation can be sent because the total exceeds INR ${Number(workflowApproval?.approval_threshold || 0).toLocaleString("en-IN")}.`}</p></div> : null}
      {approvalRequired && canManageApproval && quote.status === "draft" ? <div className="panel p-4"><label className="mb-1 block text-xs text-[var(--text-secondary)]">Approval comment</label><textarea className="input-ui min-h-20 w-full px-3 py-2" placeholder="Why this quote is approved, what was checked, or any conditions." value={approvalComment} onChange={(e) => setApprovalComment(e.target.value)} />{quote.approval_comment ? <p className="mt-2 text-xs text-[var(--text-secondary)]">Saved comment: {quote.approval_comment}</p> : null}</div> : null}
      {["sent", "under_negotiation", "draft"].includes(quote.status) && quote.document_type !== "invoice" ? <div className="grid gap-4 xl:grid-cols-2"><div className="panel p-4"><h2 className="font-semibold">Negotiation Notes</h2><div className="mt-3 space-y-3"><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Customer objections</label><textarea className="input-ui min-h-28 w-full px-3 py-2" placeholder="Price, delivery, spec mismatch, approval delay, competitor reference, etc." value={negotiationForm.customer_objections} onChange={(e) => setNegotiationForm((p) => ({ ...p, customer_objections: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Internal negotiation note</label><textarea className="input-ui min-h-28 w-full px-3 py-2" placeholder="Internal negotiation position, fallback terms, approval conditions, or sales strategy." value={negotiationForm.internal_negotiation_note} onChange={(e) => setNegotiationForm((p) => ({ ...p, internal_negotiation_note: e.target.value }))} /></div><button className="btn-primary px-3 py-2" onClick={async () => { try { await api.updateNegotiation(quote.id, negotiationForm); toast.success("Negotiation notes saved"); await load(); } catch (err) { toast.error(err?.message ?? "Failed to save negotiation notes"); } }}>Save Negotiation Notes</button></div></div><div className="panel p-4"><h2 className="font-semibold">AI Next Best Action</h2><div className="mt-3">{nextActionLoading ? <p className="text-sm text-[var(--text-secondary)]">Generating recommendation...</p> : nextAction?.guidance ? <pre className="whitespace-pre-wrap rounded-md bg-[var(--background)] p-3 text-sm">{nextAction.guidance}</pre> : <p className="text-sm text-[var(--text-secondary)]">Send the quotation or move it into negotiation to get a recommendation.</p>}{nextAction?.warning ? <p className="mt-2 text-xs text-amber-500">{nextAction.warning}</p> : null}<button className="btn-secondary mt-3 px-3 py-2" onClick={async () => { try { setNextActionLoading(true); setNextAction(await api.getNextBestAction(quote.id)); } catch (err) { toast.error(err?.message ?? "Failed to load next action"); } finally { setNextActionLoading(false); } }}>Refresh AI Guidance</button></div></div></div> : null}
      {quote.document_type === "invoice" ? <div className="grid gap-4 xl:grid-cols-[0.95fr_1.2fr]"><div className="panel p-4"><h2 className="font-semibold">Invoice Finance</h2><div className="mt-3 grid gap-3 md:grid-cols-2"><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Due Date</label><input className="input-ui w-full px-3 py-2" type="date" value={invoiceFinanceForm.due_date} onChange={(e) => setInvoiceFinanceForm((p) => ({ ...p, due_date: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Payment Status</label><select className="input-ui w-full px-3 py-2" value={invoiceFinanceForm.payment_status} onChange={(e) => setInvoiceFinanceForm((p) => ({ ...p, payment_status: e.target.value }))}><option value="unpaid">Unpaid</option><option value="partially_paid">Partially Paid</option><option value="paid">Paid</option><option value="overdue">Overdue</option></select></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Amount Received</label><input className="input-ui w-full px-3 py-2" type="number" step="0.01" value={invoiceFinanceForm.amount_received} onChange={(e) => setInvoiceFinanceForm((p) => ({ ...p, amount_received: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Payment Reference</label><input className="input-ui w-full px-3 py-2" value={invoiceFinanceForm.payment_reference} onChange={(e) => setInvoiceFinanceForm((p) => ({ ...p, payment_reference: e.target.value }))} /></div></div><div className="mt-3 flex justify-between gap-2 text-sm"><p>Received: {inr(quote.amount_received)}</p><p>Outstanding: {inr(Number(quote.total_amount || 0) - Number(quote.amount_received || 0))}</p></div><button className="btn-primary mt-3 px-3 py-2" onClick={async () => { try { await api.updateInvoiceFinance(quote.id, invoiceFinanceForm); toast.success("Invoice finance updated"); await load(); } catch (err) { toast.error(err?.message ?? "Failed to update invoice finance"); } }}>Save Finance Details</button></div><div className="panel p-4"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Payments Received</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Receipt history for this invoice, inspired by Zoho Books payment tracking.</p></div><button className="btn-primary px-3 py-2 text-sm" onClick={() => openPaymentModal()} disabled={Number(quote.total_amount || 0) - Number(quote.amount_received || 0) <= 0.009}>Record Payment</button></div><div className="mt-3 space-y-3">{invoicePayments.length ? invoicePayments.map((payment) => <div key={payment.id} className="rounded-2xl border border-[var(--border)] p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium">#{payment.payment_number}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{formatDisplayDate(payment.payment_date)} • {payment.payment_mode ? String(payment.payment_mode).replace(/_/g, " ") : "Payment received"}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">Reference: {safeText(payment.reference_number)}</p></div><div className="text-right"><p className="font-semibold">{inr(payment.allocated_amount || payment.amount)}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{Number(payment.allocation_count || 0) > 1 ? "Allocated across multiple invoices" : "Single invoice receipt"}</p></div></div><div className="mt-3 flex flex-wrap gap-2">{Number(payment.allocation_count || 0) <= 1 ? <button className="btn-secondary px-2 py-1 text-xs" onClick={async () => { try { const full = await getPaymentReceivedById(payment.id); openPaymentModal(full); } catch (err) { toast.error(err?.message ?? "Failed to load payment"); } }}>Edit</button> : <Link href="/payments-received" className="btn-secondary px-2 py-1 text-xs">Manage in Payments</Link>}{Number(payment.allocation_count || 0) <= 1 ? <button className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={async () => { try { await removePaymentReceived(payment.id); toast.success("Payment deleted"); await load(); } catch (err) { toast.error(err?.message ?? "Failed to delete payment"); } }}>Delete</button> : <p className="text-xs text-[var(--text-secondary)]">Delete or reallocate this payment from the Payments Received module.</p>}</div></div>) : <p className="text-sm text-[var(--text-secondary)]">No payments recorded yet for this invoice.</p>}</div></div></div> : null}
      {!isAccountant ? <div className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">Email Communications</p>
            <p className="text-xs text-[var(--text-secondary)]">{quote.source_sender_email ? `Thread source: ${quote.source_sender_email}` : "No source thread found. Email will be sent as new conversation."}</p>
          </div>
          <button className="btn-primary px-3 py-2 text-sm" onClick={() => setEmailOpen(true)}>Send to Customer</button>
        </div>
      </div> : null}

      <div className="panel p-4 space-y-3">
        <h2 className="font-semibold">Documents ({documentsApi.items.length})</h2>
        {!isAccountant ? <DocumentUpload disabled={documentsApi.loading} blocked={documentsApi.items.length >= 20} onUpload={documentsApi.upload} /> : null}
        {documentsApi.items.length >= 15 ? <p className="text-xs text-yellow-500">Warning: This entity already has {documentsApi.items.length} documents.</p> : null}
        <DocumentList items={documentsApi.items} currentUserId={user?.id} currentUserRole={user?.role} onDownload={documentsApi.download} onDelete={documentsApi.remove} />
      </div>

      <div className="panel space-y-4 p-5">
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Quote ID</p>
            <p className="text-sm font-medium">{formatQuoteDisplay(quote.quote_number)} Rev{quote.version}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Creation Date</p>
            <p className="text-sm">{formatDisplayDate(quote.created_at)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Valid Until</p>
            <p className="text-sm">{formatDisplayDate(quote.valid_until)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Company</p>
            <p className="text-sm">{quote.company_name || "-"}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Kind Attention</p>
            <p className="text-sm">{quote.company_contact_name || quote.contact_name || "-"}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Reference #</p>
            <p className="text-sm">{safeText(quote.reference_number)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Salesperson</p>
            <p className="text-sm">{safeText(quote.salesperson_name || quote.lead_owner_name || quote.created_by_name)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Project Name</p>
            <p className="text-sm">{safeText(quote.project_name)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Place of Supply</p>
            <p className="text-sm">{safeText(quote.place_of_supply || quote.company_state)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">GST Treatment</p>
            <p className="text-sm">{safeText(quote.gst_treatment, "Registered Business - Regular")}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">GSTIN</p>
            <p className="text-sm">{safeText(quote.gstin_snapshot || quote.company_gst_number)}</p>
          </div>
          {quote.document_type === "invoice" ? <div>
            <p className="text-xs text-[var(--text-secondary)]">Due Date</p>
            <p className="text-sm">{formatDisplayDate(quote.due_date)}</p>
          </div> : null}
          {quote.document_type === "invoice" ? <div>
            <p className="text-xs text-[var(--text-secondary)]">Payment Status</p>
            <p className="text-sm">{safeText(String(quote.payment_status || "unpaid").replace(/_/g, " "))}</p>
          </div> : null}
        </div>

        {quote.subject ? (
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Subject</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{quote.subject}</p>
          </div>
        ) : null}

        {quote.status === "accepted" ? <p className="text-sm">Acceptance: {quote.po_reference || quote.acceptance_note || "-"}</p> : null}
        {quote.status === "rejected" ? <p className="text-sm">Rejection reason: {quote.rejection_reason || "-"}</p> : null}

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="font-medium">Bill To</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{quote.billing_address || "-"}</p>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3">
            <p className="font-medium">Ship To</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{quote.delivery_address || quote.billing_address || "-"}</p>
          </div>
        </div>

        <div className="horizontal-scroll-indicator rounded-md border border-[var(--border)]">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">#</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Description</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Part</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Qty</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Unit</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Unit Price</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Tax</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">HSN</th>
                <th className="border border-[var(--border)] px-2 py-2 text-center align-middle">Total</th>
              </tr>
            </thead>
            <tbody>
              {(quote.line_items || []).map((it) => (
                <tr key={it.id}>
                  <td className="border border-[var(--border)] px-2 py-2 text-center align-middle">{it.line_number}</td>
                  <td className="border border-[var(--border)] px-2 py-2 align-middle">{it.description}</td>
                  <td className="border border-[var(--border)] px-2 py-2 align-middle">{it.part_number || ""}</td>
                  <td className="border border-[var(--border)] px-2 py-2 text-center align-middle">{it.quantity}</td>
                  <td className="border border-[var(--border)] px-2 py-2 text-center align-middle">{it.unit || ""}</td>
                  <td className="border border-[var(--border)] px-2 py-2 text-right align-middle">{inr(it.unit_price)}</td>
                  <td className="border border-[var(--border)] px-2 py-2 text-center align-middle">{taxLabelFromPct(taxPctFromCode(it.tax_code) ?? it.tax_pct ?? quote.tax_pct)}</td>
                  <td className="border border-[var(--border)] px-2 py-2 text-center align-middle">{it.hsn_code || ""}</td>
                  <td className="border border-[var(--border)] px-2 py-2 text-right align-middle">{inr(it.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ml-auto w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">Commercial Totals</p>
          <div className="mt-3 space-y-2 text-sm">
            {totalsRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4">
                <span className={row.tone === "muted" ? "text-[var(--text-secondary)]" : "text-[var(--text-strong)]"}>{row.label}</span>
                <span className="font-medium">{inr(row.value)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between gap-4 text-base font-semibold">
              <span>Grand Total</span>
              <span>{inr(quote.total_amount)}</span>
            </div>
          </div>
        </div>

        {quote.notes ? (
          <div>
            <p className="mb-1 text-xs text-[var(--text-secondary)]">Commercial Notes</p>
            <p className="rounded-md bg-[var(--background)] p-3 whitespace-pre-wrap text-sm">{quote.notes}</p>
          </div>
        ) : null}

        {quote.terms_and_conditions ? (
          <div>
            <p className="mb-1 text-xs text-[var(--text-secondary)]">Terms & Conditions</p>
            <p className="rounded-md bg-[var(--background)] p-3 whitespace-pre-wrap text-sm">{quote.terms_and_conditions}</p>
          </div>
        ) : null}
      </div>
      <div className="panel p-4"><h2 className="font-semibold">Version History</h2><div className="mt-3 space-y-2">{versions.map((v) => <div key={v.id} className="flex items-center justify-between text-sm"><span>Rev{v.version} • {v.status}</span><span>{inr(v.total_amount)} • {v.sent_at || "not sent"} • {v.revision_note || "-"}</span></div>)}</div></div>
      {quote.version > 1 ? <div className="panel p-4"><h2 className="font-semibold">Revision Compare</h2>{comparisonLoading ? <p className="mt-3 text-sm text-[var(--text-secondary)]">Loading revision comparison...</p> : comparison ? <div className="mt-3 space-y-3 text-sm"><p>Comparing current {formatQuoteDisplay(comparison.current.quote_number)} Rev{comparison.current.version} against Rev{comparison.previous.version}.</p><div className="grid gap-3 md:grid-cols-3"><div className="rounded-md border border-[var(--border)] p-3"><p className="text-xs text-[var(--text-secondary)]">Total Delta</p><p className="mt-1 font-medium">{inr(comparison.diff.summary.total_amount)}</p></div><div className="rounded-md border border-[var(--border)] p-3"><p className="text-xs text-[var(--text-secondary)]">Added Items</p><p className="mt-1 font-medium">{comparison.diff.line_items.added.length}</p></div><div className="rounded-md border border-[var(--border)] p-3"><p className="text-xs text-[var(--text-secondary)]">Changed Items</p><p className="mt-1 font-medium">{comparison.diff.line_items.changed.length}</p></div></div>{comparison.diff.line_items.changed.length ? <div><p className="font-medium">Changed line items</p><div className="mt-2 space-y-2">{comparison.diff.line_items.changed.map((item, index) => <div key={`${item.current.id}-${index}`} className="rounded-md border border-[var(--border)] p-3"><p className="font-medium">{item.current.description}</p><p className="text-xs text-[var(--text-secondary)]">Qty {item.previous.quantity} → {item.current.quantity} | Rate {inr(item.previous.unit_price)} → {inr(item.current.unit_price)}</p></div>)}</div></div> : null}{comparison.diff.line_items.added.length ? <div><p className="font-medium">Added line items</p><div className="mt-2 space-y-2">{comparison.diff.line_items.added.map((item) => <div key={item.id} className="rounded-md border border-[var(--border)] p-3"><p>{item.description}</p></div>)}</div></div> : null}</div> : <p className="mt-3 text-sm text-[var(--text-secondary)]">No prior revision available to compare.</p>}</div> : null}
      {!isAccountant && emailOpen ? <div className="fixed inset-0 z-40 bg-black/30 p-4"><div className="panel mx-auto mt-10 w-full max-w-3xl p-4"><h3 className="font-semibold">Send {quote.document_type === "invoice" ? "Invoice" : "Quotation"} Email</h3><div className="mt-3 grid gap-2 md:grid-cols-2"><select className="input-ui px-3 py-2" value={emailForm.mode} onChange={(e) => setEmailForm((p) => ({ ...p, mode: e.target.value, cc_email: e.target.value === "reply_thread" ? (quote.source_cc_recipients || p.cc_email || "") : "", bcc_email: e.target.value === "reply_thread" ? (quote.source_bcc_recipients || p.bcc_email || "") : "" }))}><option value="reply_thread">Reply to Existing Thread (Recommended)</option><option value="new_email">Send as New Email</option></select><input className="input-ui px-3 py-2" placeholder="To" value={emailForm.to_email} onChange={(e) => setEmailForm((p) => ({ ...p, to_email: e.target.value }))} /><input className="input-ui px-3 py-2" placeholder="CC (optional)" value={emailForm.cc_email} onChange={(e) => setEmailForm((p) => ({ ...p, cc_email: e.target.value }))} /><input className="input-ui px-3 py-2" placeholder="BCC (optional)" value={emailForm.bcc_email} onChange={(e) => setEmailForm((p) => ({ ...p, bcc_email: e.target.value }))} /></div><input className="input-ui mt-2 w-full px-3 py-2" placeholder="Subject" value={emailForm.subject} onChange={(e) => setEmailForm((p) => ({ ...p, subject: e.target.value }))} /><textarea className="input-ui mt-2 min-h-20 w-full px-3 py-2" placeholder="Instruction for AI draft" value={emailForm.instruction} onChange={(e) => setEmailForm((p) => ({ ...p, instruction: e.target.value }))} /><textarea className="input-ui mt-2 min-h-48 w-full px-3 py-2" placeholder="Body" value={emailForm.body} onChange={(e) => setEmailForm((p) => ({ ...p, body: e.target.value }))} /><div className="mt-2 rounded-md border border-[var(--border)] bg-white/5 p-3"><p className="text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Attached PDF</p><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{`${quote.quote_number || "document"}-Rev${quote.version || 1}.pdf`}</p><div className="flex gap-2"><button className="btn-secondary px-2 py-1 text-xs" onClick={async () => { try { await openPdfPreview(); } catch (err) { toast.error(err?.message ?? "Failed to preview PDF"); } }}>View PDF</button><button className="btn-secondary px-2 py-1 text-xs" onClick={async () => { try { await downloadPdf(); } catch (err) { toast.error(err?.message ?? "Failed to download PDF"); } }}>Download</button></div></div></div><div className="mt-3 flex justify-end gap-2"><button className="btn-secondary px-3 py-2" onClick={async () => { try { setEmailDrafting(true); const draft = await api.emailDraft(quote.id, { instruction: emailForm.instruction || undefined }); setEmailForm((p) => ({ ...p, mode: draft.mode || p.mode, to_email: draft.to_email || p.to_email, subject: draft.subject || p.subject, body: draft.body || p.body })); } catch (err) { toast.error(err?.message ?? "Failed to generate AI email"); } finally { setEmailDrafting(false); } }}>{emailDrafting ? "Generating..." : "Draft with AI"}</button><button className="btn-secondary px-3 py-2" onClick={() => setEmailOpen(false)}>Cancel</button><button className="btn-primary px-3 py-2" disabled={emailSending} onClick={async () => { try { setEmailSending(true); await api.sendEmail(quote.id, { mode: emailForm.mode, to_email: emailForm.to_email, cc_email: emailForm.cc_email || undefined, bcc_email: emailForm.bcc_email || undefined, subject: emailForm.subject, body: emailForm.body }); toast.success("Email sent successfully with PDF attachment"); setEmailOpen(false); } catch (err) { toast.error(err?.message ?? "Failed to send email"); } finally { setEmailSending(false); } }}>{emailSending ? "Sending..." : "Send Email"}</button></div></div></div> : null}
      <MarkSentModal open={sentOpen} quotation={quote} sentToEmail={sentToEmail} setSentToEmail={setSentToEmail} onClose={() => setSentOpen(false)} onConfirm={async () => { try { await api.send(quote.id, { sent_to_email: sentToEmail || undefined }); toast.success("Quotation marked as sent"); setSentOpen(false); await load(); } catch (err) { toast.error(err?.message ?? "Failed to mark quotation sent"); } }} />
      {outcome ? <div className="fixed inset-0 z-40 bg-black/30 p-4"><div className="panel mx-auto mt-16 w-full max-w-lg p-4"><h3 className="font-semibold">{outcome === "accepted" ? "Mark Quotation Accepted" : "Mark Quotation Rejected"}</h3>{outcome === "accepted" ? <div className="mt-3 grid gap-2"><input className="input-ui px-3 py-2" placeholder="PO reference (optional)" value={outcomeForm.po_reference} onChange={(e) => setOutcomeForm((p) => ({ ...p, po_reference: e.target.value }))} /><textarea className="input-ui min-h-24 px-3 py-2" placeholder="Acceptance note (optional)" value={outcomeForm.acceptance_note} onChange={(e) => setOutcomeForm((p) => ({ ...p, acceptance_note: e.target.value }))} /></div> : <textarea className="input-ui mt-3 min-h-24 w-full px-3 py-2" placeholder="Rejection reason *" value={outcomeForm.rejection_reason} onChange={(e) => setOutcomeForm((p) => ({ ...p, rejection_reason: e.target.value }))} />}<div className="mt-4 flex justify-end gap-2"><button className="btn-secondary px-3 py-2" onClick={() => setOutcome(null)}>Cancel</button><button className="btn-primary px-3 py-2" onClick={async () => { if (outcome === "rejected" && !outcomeForm.rejection_reason.trim()) { toast.error("Rejection reason is required"); return; } try { await api.updateStatus(quote.id, outcome, outcomeForm); toast.success(outcome === "accepted" ? "Quotation accepted" : "Quotation rejected"); setOutcome(null); await load(); } catch (err) { toast.error(err?.message ?? "Failed to update quotation outcome"); } }}>{outcome === "accepted" ? "Mark Accepted" : "Mark Rejected"}</button></div></div></div> : null}
      {paymentModalOpen ? <div className="fixed inset-0 z-40 bg-black/30 p-4"><div className="panel mx-auto mt-16 w-full max-w-2xl p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{editingPayment ? "Edit Payment Received" : "Record Payment Received"}</h3><p className="mt-1 text-sm text-[var(--text-secondary)]">This updates the invoice receipt history and keeps paid / partial / overdue status in sync.</p></div><button className="btn-secondary px-3 py-2" onClick={() => { setPaymentModalOpen(false); setEditingPayment(null); }}>Close</button></div><div className="mt-4 grid gap-3 md:grid-cols-2"><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Payment Date</label><input className="input-ui w-full px-3 py-2" type="date" value={paymentForm.payment_date} onChange={(e) => setPaymentForm((p) => ({ ...p, payment_date: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Applied Amount</label><input className="input-ui w-full px-3 py-2" type="number" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Payment Mode</label><select className="input-ui w-full px-3 py-2" value={paymentForm.payment_mode} onChange={(e) => setPaymentForm((p) => ({ ...p, payment_mode: e.target.value }))}><option value="bank_transfer">Bank Transfer</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="cheque">Cheque</option><option value="card">Card</option></select></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Deposit To</label><input className="input-ui w-full px-3 py-2" value={paymentForm.deposit_to} onChange={(e) => setPaymentForm((p) => ({ ...p, deposit_to: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Reference Number</label><input className="input-ui w-full px-3 py-2" value={paymentForm.reference_number} onChange={(e) => setPaymentForm((p) => ({ ...p, reference_number: e.target.value }))} /></div><div><label className="mb-1 block text-xs text-[var(--text-secondary)]">Tax Deducted / TDS</label><input className="input-ui w-full px-3 py-2" type="number" step="0.01" value={paymentForm.tax_deducted_amount} onChange={(e) => setPaymentForm((p) => ({ ...p, tax_deducted_amount: e.target.value }))} /></div></div><div className="mt-3"><label className="mb-1 block text-xs text-[var(--text-secondary)]">Notes</label><textarea className="input-ui min-h-24 w-full px-3 py-2" value={paymentForm.notes} onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))} /></div><div className="mt-4 flex justify-end gap-2"><button className="btn-secondary px-3 py-2" onClick={() => { setPaymentModalOpen(false); setEditingPayment(null); }}>Cancel</button><button className="btn-primary px-3 py-2" onClick={async () => { try { const payload = { company_id: quote.company_id, customer_display_name: quote.company_name, payment_date: paymentForm.payment_date, amount: Number(paymentForm.amount || 0), payment_mode: paymentForm.payment_mode, deposit_to: paymentForm.deposit_to || undefined, reference_number: paymentForm.reference_number || undefined, notes: paymentForm.notes || undefined, tax_deducted_amount: Number(paymentForm.tax_deducted_amount || 0), allocations: [{ invoice_id: quote.id, applied_amount: Number(paymentForm.amount || 0) }] }; if (editingPayment?.id) { await updatePaymentReceived(editingPayment.id, payload); toast.success("Payment updated"); } else { await createPaymentReceived(payload); toast.success("Payment recorded"); } setPaymentModalOpen(false); setEditingPayment(null); await load(); } catch (err) { toast.error(err?.message ?? "Failed to save payment"); } }}>{editingPayment ? "Save Payment" : "Record Payment"}</button></div></div></div> : null}
    </section>
  );
}
