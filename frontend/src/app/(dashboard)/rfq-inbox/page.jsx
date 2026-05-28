"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import { useRfqInbox } from "@/hooks/use-rfq-inbox";
import { useLeads } from "@/hooks/use-leads";
import { useCompanies } from "@/hooks/use-companies";
import { useCompanyContacts } from "@/hooks/use-company-contacts";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

const FILTERS = ["all", "high", "medium", "unknown", "ignored", "converted", "ai_analysis"];

function normalizeThreadSubject(subject) {
  return String(subject ?? "")
    .trim()
    .replace(/^(re|fw|fwd)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function toTime(value) {
  const time = value ? new Date(value).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function toDateInputValue(value) {
  if (!value) return "";
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function prettifySenderName(item) {
  const name = String(item?.sender_name ?? "").trim();
  if (name) return name;
  const email = String(item?.sender_email ?? "").trim().toLowerCase();
  const local = email.includes("@") ? email.split("@")[0] : email;
  if (!local) return "Sender";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function cleanEmailText(raw, { truncate = 0 } = {}) {
  const text = String(raw ?? "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<meta[^>]*>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/td>/gi, "  ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, "\"")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  let cleaned = text
    .replace(/\n(?:INTERNAL|EXTERNAL)\b[\s\S]*$/i, "")
    .replace(/\nFrom:[\s\S]*$/i, "")
    .replace(/\nSent:[\s\S]*$/i, "")
    .replace(/\nCc:[\s\S]*$/i, "")
    .replace(/\nSubject:[\s\S]*$/i, "")
    .replace(/\nRegards,[\s\S]*$/i, "\nRegards,")
    .replace(/\nThanks(?: and Regards)?[\s\S]*$/i, "\nThanks")
    .replace(/\nBest Regards[\s\S]*$/i, "\nBest Regards")
    .replace(/\nKind Regards[\s\S]*$/i, "\nKind Regards")
    .replace(/\nSincerely[\s\S]*$/i, "\nSincerely")
    .trim();
  cleaned = cleaned
    .split(/\n{2,}/)
    .map((block) => block.replace(/\n/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
  if (truncate && cleaned.length > truncate) {
    return `${cleaned.slice(0, truncate - 3)}...`;
  }
  return cleaned;
}

function cleanSnippet(raw) {
  return cleanEmailText(raw, { truncate: 280 });
}

function matchesFilter(item, filter) {
  if (filter === "ai_analysis") return false;
  if (filter === "all") return item.status !== "ignored";
  if (filter === "high") return item.confidence_label === "high" && item.status === "detected";
  if (filter === "medium") return item.confidence_label === "medium" && item.status === "detected";
  if (filter === "unknown") return !item.matched_company_id && item.status === "detected";
  if (filter === "ignored") return item.status === "ignored";
  if (filter === "converted") return item.status === "converted" || item.status === "linked";
  return true;
}

function buildThreadCards(items) {
  const groups = new Map();
  for (const item of items) {
    const subjectKey = normalizeThreadSubject(item.subject);
    const companyKey = item.matched_company_id || item.sender_domain || "unknown";
    const threadKey = `${companyKey}::${subjectKey || item.provider_message_id}`;
    const current = groups.get(threadKey) ?? [];
    current.push(item);
    groups.set(threadKey, current);
  }

  return Array.from(groups.values()).map((messages) => {
    const sorted = [...messages].sort((a, b) => toTime(a.received_at) - toTime(b.received_at));
    const root = sorted.find((item) => !/^(re|fw|fwd)\s*:/i.test(String(item.subject ?? "").trim())) ?? sorted[0];
    const latest = sorted[sorted.length - 1];
    const highestConfidence = sorted.reduce((best, item) => (item.confidence_score > best.confidence_score ? item : best), root);
    const extractedSourceMessage = sorted.find((item) => Array.isArray(item.extracted_line_items) && item.extracted_line_items.length > 0) ?? root;
    const reasons = Array.from(new Set(sorted.flatMap((item) => item.detected_reasons || [])));
    const attachmentNames = Array.from(new Set(sorted.flatMap((item) => item.attachment_filenames || [])));
    return {
      ...root,
      id: root.id,
      subject: root.subject,
      snippet: latest.snippet || root.snippet,
      confidence_score: highestConfidence.confidence_score,
      confidence_label: highestConfidence.confidence_label,
      detected_reasons: reasons,
      attachment_filenames: attachmentNames,
      has_attachments: attachmentNames.length > 0 || sorted.some((item) => item.has_attachments),
      attachment_count: attachmentNames.length || sorted.reduce((sum, item) => sum + Number(item.attachment_count || 0), 0),
      extracted_line_items: extractedSourceMessage.extracted_line_items || [],
      extraction_source: extractedSourceMessage.extraction_source || null,
      latest_followup_at: latest.received_at || null,
      original_received_at: root.received_at || null,
      reply_count: Math.max(0, sorted.length - 1),
      thread_messages: sorted
    };
  }).sort((a, b) => toTime(b.latest_followup_at) - toTime(a.latest_followup_at));
}

function mergeThreadMessages(localMessages, remoteMessages) {
  const merged = new Map();
  [...(localMessages || []), ...(remoteMessages || [])].forEach((message) => {
    const key = message.provider_message_id || message.id;
    if (!key) return;
    const existing = merged.get(key) || {};
    merged.set(key, {
      ...existing,
      ...message,
      attachment_filenames: Array.from(new Set([...(existing.attachment_filenames || []), ...(message.attachment_filenames || [])]))
    });
  });
  return Array.from(merged.values()).sort((a, b) => toTime(a.received_at) - toTime(b.received_at));
}

function filterThreadMessagesBySubject(messages, threadSubject) {
  const base = normalizeThreadSubject(threadSubject);
  return (messages || []).filter((message) => {
    const current = normalizeThreadSubject(message.subject);
    return !base || !current || current === base;
  });
}

function formatExtractedRate(value) {
  if (value == null || value === "") return "-";
  return Number.isFinite(Number(value)) ? `INR ${Number(value)}` : String(value);
}

function parseThreadSummarySections(summary) {
  const text = String(summary ?? "").trim();
  if (!text) return [];
  const labels = [
    "OVERVIEW:",
    "CUSTOMER REQUIREMENT:",
    "FOLLOW-UP HISTORY:",
    "DEADLINES / URGENCY:",
    "SALES TAKEAWAY:"
  ];
  const escaped = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "g");
  const parts = text.split(regex).filter(Boolean);
  const sections = [];
  for (let i = 0; i < parts.length; i += 2) {
    const title = String(parts[i] || "").trim();
    const body = String(parts[i + 1] || "").trim();
    if (!title || !body) continue;
    sections.push({
      title: title.replace(/:$/, ""),
      body
    });
  }
  return sections;
}

function formatSummarySectionBody(body) {
  return String(body ?? "").replace(
    /Latest visible customer message summary:\s*/i,
    "Latest visible customer message summary:\n"
  );
}

export default function RfqInboxPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inbox = useRfqInbox();
  const leads = useLeads({ limit: 100, page: 1 });
  const companies = useCompanies({ limit: 100, page: 1 });
  const companyContacts = useCompanyContacts();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [selectedCompanyId, setSelectedCompanyId] = useState(null);
  const [threadOpen, setThreadOpen] = useState(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [expandedThreadMessages, setExpandedThreadMessages] = useState({});
  const [threadSummary, setThreadSummary] = useState("");
  const [threadSummaryLoading, setThreadSummaryLoading] = useState(false);
  const [replyEditors, setReplyEditors] = useState({});
  const [replyDraftingKey, setReplyDraftingKey] = useState("");
  const [replySendingKey, setReplySendingKey] = useState("");
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState("create_lead_and_rfq");
  const [form, setForm] = useState({ companyId: "", contactId: "", leadId: "", leadTitle: "", rfqTitle: "", rfqReference: "", deadline: "", notes: "" });
  const [modalContacts, setModalContacts] = useState([]);
  const [attachmentMap, setAttachmentMap] = useState({});
  const [zoho, setZoho] = useState({ configured: false, connected: false });
  const [zohoStatusLoaded, setZohoStatusLoaded] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [companyAnalysis, setCompanyAnalysis] = useState(null);
  const [companyAnalysisLoading, setCompanyAnalysisLoading] = useState(false);

  const loadInboxState = useCallback(async () => {
    const status = await inbox.zohoStatus();
    setZoho(status);
    setItems(await inbox.detected());
    await companies.list({ limit: 100, page: 1 });
  }, [companies.list, inbox.detected, inbox.zohoStatus]);

  useEffect(() => {
    if (!selected && !threadOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [selected, threadOpen]);

  useEffect(() => {
    void (async () => {
      try {
        await loadInboxState();
      } catch {
        setZoho({ configured: false, connected: false });
      } finally {
        setZohoStatusLoaded(true);
      }
    })();
  }, [loadInboxState]);

  useRefreshOnReturn(async () => {
    try {
      await loadInboxState();
    } catch {
      setZoho({ configured: false, connected: false });
    }
  }, { enabled: zohoStatusLoaded });

  useEffect(() => {
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    if (!code || (state !== "rfq_inbox" && state !== "vendor_sheet_sync")) return;
    const handledKey = `zoho_oauth_handled:${state}:${code}`;
    if (typeof window !== "undefined") {
      if (window.sessionStorage.getItem(handledKey) === "1") {
        router.replace(state === "vendor_sheet_sync" ? "/vendors" : "/rfq-inbox");
        return;
      }
      window.sessionStorage.setItem(handledKey, "1");
    }
    void (async () => {
      try {
        if (state === "vendor_sheet_sync") {
          await apiJson("/api/vendors/zoho-sheet/callback", {
            method: "POST",
            token: getStoredToken(),
            body: JSON.stringify({ code })
          });
          toast.success("Zoho Workspace connected for vendor sheet sync");
        } else {
          await inbox.zohoCallback(code);
          toast.success("Zoho Mail connected");
          const status = await inbox.zohoStatus();
          setZoho(status);
        }
      } catch (err) {
        toast.error(err?.message ?? "Failed to complete Zoho connection");
      } finally {
        router.replace(state === "vendor_sheet_sync" ? "/vendors" : "/rfq-inbox");
      }
    })();
  }, [searchParams, router]);

  useEffect(() => {
    if (!selected || !form.companyId) {
      setModalContacts([]);
      return;
    }
    void (async () => {
      try {
        const rows = await companyContacts.list(form.companyId);
        setModalContacts(rows?.filter((item) => item.is_active) ?? []);
      } catch {
        setModalContacts([]);
      }
    })();
  }, [selected, form.companyId]);

  const threadedItems = useMemo(() => buildThreadCards(items), [items]);

  const companyCards = useMemo(() => {
    const counts = new Map();
    threadedItems.forEach((item) => {
      if (!item.matched_company_id) return;
      const current = counts.get(item.matched_company_id) ?? { total: 0, high: 0, active: 0 };
      current.total += 1;
      if (item.confidence_label === "high") current.high += 1;
      if (item.status === "detected") current.active += 1;
      counts.set(item.matched_company_id, current);
    });
    return companies.items.map((company) => ({
      ...company,
      rfqInboxCounts: counts.get(company.id) ?? { total: 0, high: 0, active: 0 }
    }));
  }, [companies.items, threadedItems]);

  const selectedCompany = useMemo(
    () => companyCards.find((company) => company.id === selectedCompanyId) ?? null,
    [companyCards, selectedCompanyId]
  );

  const scopedItems = useMemo(() => {
    if (!selectedCompanyId) return [];
    if (selectedCompanyId === "unknown") return threadedItems.filter((item) => !item.matched_company_id);
    return threadedItems.filter((item) => item.matched_company_id === selectedCompanyId);
  }, [threadedItems, selectedCompanyId]);

  const filtered = useMemo(() => scopedItems.filter((item) => matchesFilter(item, filter)), [scopedItems, filter]);

  useEffect(() => {
    if (filter !== "ai_analysis") return;
    if (!selectedCompanyId || selectedCompanyId === "unknown") {
      setCompanyAnalysis(null);
      setCompanyAnalysisLoading(false);
      return;
    }
    let active = true;
    void (async () => {
      try {
        setCompanyAnalysisLoading(true);
        const output = await inbox.companyAnalysis(selectedCompanyId);
        if (!active) return;
        setCompanyAnalysis(output);
      } catch (err) {
        if (!active) return;
        toast.error(err?.message ?? "Failed to load AI analysis");
      } finally {
        if (active) setCompanyAnalysisLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [filter, selectedCompanyId, inbox.companyAnalysis]);

  async function reload() {
    setItems(await inbox.detected());
  }

  async function onScan() {
    try {
      setScanning(true);
      const res = await inbox.scan(30);
      toast.success(`Scan complete: ${res.detected} detections`);
      await reload();
    } catch (err) {
      toast.error(err?.message ?? "Scan failed");
    } finally {
      setScanning(false);
    }
  }

function openCreateModal(item) {
  setMode("create_lead_and_rfq");
  setSelected(item);
  setForm({
      companyId: item.matched_company_id ?? "",
      contactId: item.matched_contact_id ?? "",
      leadId: "",
    leadTitle: item.subject || "RFQ Lead",
    rfqTitle: item.subject || "RFQ from email",
    rfqReference: "",
    deadline: toDateInputValue(item.suggested_deadline),
    notes: ""
  });
}

function openLinkModal(item) {
  setMode("attach_to_existing_lead");
  setSelected(item);
  setForm({
      companyId: item.matched_company_id ?? "",
      contactId: item.matched_contact_id ?? "",
      leadId: "",
    leadTitle: item.subject || "RFQ Lead",
    rfqTitle: item.subject || "RFQ from email",
    rfqReference: "",
    deadline: toDateInputValue(item.suggested_deadline),
    notes: ""
  });
}

  function openThread(item) {
    void (async () => {
      try {
        setThreadLoading(true);
        setExpandedThreadMessages({});
        setThreadSummary("");
        setReplyEditors({});
        const thread = await inbox.thread(item.id);
        const messages = filterThreadMessagesBySubject(
          mergeThreadMessages(item.thread_messages || [], thread.messages || []),
          thread.subject || item.subject
        );
        setThreadOpen({
          ...item,
          subject: thread.subject || item.subject,
          company_name: thread.company_name || item.company_name,
          sent_replies: Array.isArray(thread.sent_replies) ? thread.sent_replies : [],
          thread_messages: messages,
          original_received_at: messages[0]?.received_at || item.original_received_at,
          latest_followup_at: messages[messages.length - 1]?.received_at || item.latest_followup_at
        });
      } catch (err) {
        toast.error(err?.message ?? "Failed to load thread");
      } finally {
        setThreadLoading(false);
      }
    })();
  }

  function generateThreadSummary() {
    if (!threadOpen?.id) return;
    void (async () => {
      try {
        setThreadSummaryLoading(true);
        const output = await inbox.summariseThread(threadOpen.id);
        setThreadSummary(output.summary || "");
      } catch (err) {
        toast.error(err?.message ?? "Failed to generate thread summary");
      } finally {
        setThreadSummaryLoading(false);
      }
    })();
  }

  function getMessageKey(message, index) {
    return String(message.provider_message_id || message.id || index);
  }

  function getRepliedStatus(message) {
    const key = String(message.provider_message_id || "");
    if (!key || !Array.isArray(threadOpen?.sent_replies)) return null;
    return threadOpen.sent_replies.find((item) => String(item.replied_to_provider_message_id) === key) ?? null;
  }

  async function generateReplyDraft(message, index) {
    if (!threadOpen?.id) return;
    const key = getMessageKey(message, index);
    try {
      setReplyDraftingKey(key);
      const existing = replyEditors[key];
      const payload = { provider_message_id: message.provider_message_id, instruction: existing?.instruction || "" };
      const draft = await inbox.aiReplyDraft(threadOpen.id, payload);
      setReplyEditors((prev) => ({
        ...prev,
        [key]: {
          open: true,
          instruction: prev[key]?.instruction || "",
          to_email: draft.to_email || message.sender_email || "",
          subject: draft.subject || threadOpen.subject || "Re: RFQ",
          body: draft.body || "",
          ai_draft: draft.body || ""
        }
      }));
    } catch (err) {
      toast.error(err?.message ?? "Failed to generate AI reply");
    } finally {
      setReplyDraftingKey("");
    }
  }

  async function sendReplyNow(message, index) {
    if (!threadOpen?.id) return;
    const key = getMessageKey(message, index);
    const editor = replyEditors[key];
    if (!editor?.to_email || !editor?.subject || !editor?.body) {
      toast.error("Recipient, subject, and body are required");
      return;
    }
    try {
      setReplySendingKey(key);
      const sent = await inbox.sendReply(threadOpen.id, {
        provider_message_id: message.provider_message_id,
        to_email: editor.to_email,
        subject: editor.subject,
        body: editor.body,
        ai_prompt: editor.instruction || null,
        ai_draft: editor.ai_draft || null
      });
      setThreadOpen((prev) => ({
        ...prev,
        sent_replies: [sent, ...(prev?.sent_replies || [])]
      }));
      setReplyEditors((prev) => ({
        ...prev,
        [key]: { ...prev[key], open: false }
      }));
      toast.success("Reply sent via Zoho Mail");
    } catch (err) {
      toast.error(err?.message ?? "Failed to send reply");
    } finally {
      setReplySendingKey("");
    }
  }

  async function ensureAttachments(item) {
    if (attachmentMap[item.id]?.length) return attachmentMap[item.id];
    const rows = await inbox.attachments(item.id);
    setAttachmentMap((prev) => ({ ...prev, [item.id]: rows }));
    return rows;
  }

  async function openAttachment(item, attachment, disposition) {
    try {
      const { blob, contentType } = await inbox.attachmentBlob(item.id, attachment.id, disposition);
      const url = URL.createObjectURL(blob);
      if (disposition === "inline" && (contentType.startsWith("application/pdf") || contentType.startsWith("image/") || contentType.startsWith("text/"))) {
        window.open(url, "_blank", "noopener,noreferrer");
        return;
      }
      if (disposition === "inline") {
        toast.success("Preview is not available for this file type. Downloading instead.");
      }
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.name || "attachment";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast.error(err?.message ?? "Failed to open attachment");
    }
  }

  async function reconnectZohoForSend() {
    try {
      const data = await inbox.zohoConnectUrl();
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err?.message ?? "Unable to open Zoho reconnect URL");
    }
  }

  if (!zohoStatusLoaded) {
    return <div className="panel p-5 text-sm text-[var(--text-secondary)]">Loading RFQ Inbox...</div>;
  }

  if (!zoho.connected) {
    return (
      <div className="panel p-5">
        <h1 className="text-xl font-semibold">Smart RFQ Inbox</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Detect possible RFQ and requirement emails from Zoho Mail.</p>
        {!zoho.configured ? (
          <div className="mt-4 rounded-md border border-amber-400/30 bg-amber-400/10 p-3 text-sm">
            Demo mode is active. Production mail integration requires `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, and `ZOHO_REDIRECT_URI`.
          </div>
        ) : (
          <>
            <p className="mt-4 text-sm">Demo mail is not connected. Production Zoho Mail integration is available when configured.</p>
            <button className="btn-primary mt-3 px-3 py-2" disabled={!zoho.configured} onClick={async () => {
              try {
                const data = await inbox.zohoConnectUrl();
                window.open(data.url, "_blank", "noopener,noreferrer");
              } catch (err) {
                toast.error(err?.message ?? "Unable to open Zoho connect URL");
              }
            }}>Connect Demo Mail</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="panel p-5">
        <h1 className="text-xl font-semibold">Smart RFQ Inbox</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Detect possible RFQ and requirement emails from Zoho Mail.</p>
        <button className="btn-primary mt-3 px-3 py-2" onClick={onScan} disabled={scanning || inbox.loading}>
          {scanning ? "Fetching recent mails..." : "Scan last 30 days"}
        </button>
        {zoho.connected && !zoho.has_send_scope ? (
          <div className="mt-3 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            <p>Demo mail is in read-only mode. Production mail sending is available after connecting Zoho with send scope.</p>
            <button className="btn-secondary mt-2 px-3 py-1.5 text-xs" onClick={reconnectZohoForSend}>Reconnect Demo Mail</button>
          </div>
        ) : null}
      </div>
      {!selectedCompanyId ? (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {companyCards.map((company) => (
              <button
                key={company.id}
                type="button"
                className="panel p-4 text-left transition hover:border-[var(--primary)]"
                onClick={() => {
                  setFilter("all");
                  setSelectedCompanyId(company.id);
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{company.company_name}</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{company.company_domain || company.website || company.city || "No domain set"}</p>
                  </div>
                  <span className="rounded-full bg-white/10 px-2 py-1 text-xs">{company.rfqInboxCounts.active}</span>
                </div>
                <div className="mt-3 flex gap-2 text-xs text-[var(--text-secondary)]">
                  <span>{company.rfqInboxCounts.total} detected</span>
                  <span>{company.rfqInboxCounts.high} high</span>
                </div>
              </button>
            ))}
            <button
              type="button"
              className="panel p-4 text-left transition hover:border-[var(--primary)]"
              onClick={() => {
                setFilter("unknown");
                setSelectedCompanyId("unknown");
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">Unknown Company</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Detected emails without a matched company</p>
                </div>
                <span className="rounded-full bg-white/10 px-2 py-1 text-xs">{threadedItems.filter((item) => !item.matched_company_id && item.status === "detected").length}</span>
              </div>
            </button>
          </div>
        </>
      ) : null}
      {selectedCompanyId ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <button className="text-xs text-[var(--primary)] hover:underline" onClick={() => setSelectedCompanyId(null)}>Back to companies</button>
              <h2 className="mt-1 text-lg font-semibold">{selectedCompanyId === "unknown" ? "Unknown Company" : selectedCompany?.company_name}</h2>
            </div>
          </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((name) => <button key={name} className={`rounded-full px-3 py-1 text-xs ${filter === name ? "bg-[var(--primary)] text-white" : "bg-white/5 text-[var(--text-secondary)]"}`} onClick={() => setFilter(name)}>{name}</button>)}
      </div>
      {filter === "ai_analysis" ? (
        <div className="space-y-3">
          {selectedCompanyId === "unknown" ? <div className="panel p-5 text-sm text-[var(--text-secondary)]">AI Analysis is available for mapped companies only.</div> : null}
          {selectedCompanyId !== "unknown" && companyAnalysisLoading ? <div className="panel border-[color:color-mix(in_srgb,var(--accent-blue)_14%,var(--glass-border)_86%)] bg-[color:color-mix(in_srgb,var(--glass-bg)_90%,rgba(61,142,245,0.05)_10%)] p-5 text-sm text-[var(--text-secondary)]">Generating AI analysis...</div> : null}
          {selectedCompanyId !== "unknown" && !companyAnalysisLoading && companyAnalysis ? (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="panel p-4"><p className="text-xs text-[var(--text-secondary)]">Total Threads</p><p className="mt-1 text-lg font-semibold">{companyAnalysis?.totals?.total_threads ?? 0}</p></div>
                <div className="panel p-4"><p className="text-xs text-[var(--text-secondary)]">Fresh RFQs</p><p className="mt-1 text-lg font-semibold">{companyAnalysis?.totals?.fresh_rfq_threads ?? 0}</p></div>
                <div className="panel p-4"><p className="text-xs text-[var(--text-secondary)]">Follow-up / RE</p><p className="mt-1 text-lg font-semibold">{companyAnalysis?.totals?.followup_threads ?? 0}</p></div>
                <div className="panel p-4"><p className="text-xs text-[var(--text-secondary)]">Converted or Linked</p><p className="mt-1 text-lg font-semibold">{companyAnalysis?.totals?.converted_or_linked ?? 0}</p></div>
                <div className="panel p-4"><p className="text-xs text-[var(--text-secondary)]">High Confidence</p><p className="mt-1 text-lg font-semibold">{companyAnalysis?.totals?.high_confidence ?? 0}</p></div>
                <div className="panel p-4"><p className="text-xs text-[var(--text-secondary)]">With Attachments</p><p className="mt-1 text-lg font-semibold">{companyAnalysis?.totals?.attachment_threads ?? 0}</p></div>
              </div>
              <div className="panel p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--primary)]">Urgency Watchlist</p>
                <div className="mt-2 space-y-2">
                  {(companyAnalysis.urgency_list || []).length ? companyAnalysis.urgency_list.map((row, index) => (
                    <div key={`${row.subject}-${index}`} className="rounded-md border border-[var(--border)] p-3 text-sm">
                      <p className="font-medium">{row.subject}</p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{row.sender} | {row.received_at ? new Date(row.received_at).toLocaleString() : "-"} | {row.status}</p>
                    </div>
                  )) : <p className="text-sm text-[var(--text-secondary)]">No urgent signals found.</p>}
                </div>
              </div>
              <div className="panel p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--primary)]">AI Analysis</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--text-secondary)]">{companyAnalysis.analysis || "No analysis available."}</p>
              </div>
            </>
          ) : null}
        </div>
      ) : (
      <>
      {filtered.length === 0 ? <div className="panel p-5 text-sm text-[var(--text-secondary)]">No RFQ emails detected yet</div> : null}
      <div className="space-y-3">
        {filtered.map((item) => (
          <div className="panel p-4" key={item.id}>
            {/** Processed detections should not offer duplicate create/link actions. */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <button className="text-left text-base font-semibold leading-6 hover:text-[var(--primary)] hover:underline" onClick={() => openThread(item)}>{item.subject}</button>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{prettifySenderName(item)} - {item.sender_email}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-[11px] font-medium uppercase ${item.confidence_label === "high" ? "bg-emerald-500/15 text-emerald-300" : item.confidence_label === "medium" ? "bg-amber-500/15 text-amber-300" : "bg-white/10 text-[var(--text-secondary)]"}`}>{item.confidence_label} ({item.confidence_score})</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="rounded-full bg-white/5 px-2.5 py-1">{item.company_name ? `Matched: ${item.company_name}` : "Unknown company"}</span>
              <span className="rounded-full bg-white/5 px-2.5 py-1 capitalize">{item.status}</span>
              <span className="rounded-full bg-white/5 px-2.5 py-1">{item.has_attachments ? `Attachments: ${item.attachment_count}` : "No attachments"}</span>
              {item.reply_count ? <span className="rounded-full bg-white/5 px-2.5 py-1">{`Replies: ${item.reply_count}`}</span> : null}
              {item.latest_followup_at ? <span className="rounded-full bg-white/5 px-2.5 py-1">{`Latest follow-up: ${new Date(item.latest_followup_at).toLocaleDateString()}`}</span> : null}
              {item.suggested_deadline ? <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-amber-300">{`Suggested deadline: ${item.suggested_deadline}`}</span> : null}
            </div>
            <p className="mt-3 rounded-md bg-white/5 p-3 text-sm leading-6 text-[var(--text-secondary)]">{cleanSnippet(item.snippet)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(item.detected_reasons || []).map((k) => <span key={k} className="rounded-full border border-[var(--border)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">{k}</span>)}
            </div>
            {(item.attachment_filenames || []).length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {item.attachment_filenames.map((name) => <span key={name} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">{name}</span>)}
                <button
                  className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--primary)]"
                  onClick={async () => {
                    try {
                      await ensureAttachments(item);
                    } catch (err) {
                      toast.error(err?.message ?? "Failed to load attachments");
                    }
                  }}
                >
                  Load actions
                </button>
              </div>
            ) : null}
            {(item.extracted_line_items || []).length ? (
              <div className="mt-3 rounded-md border border-[var(--border)] bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--primary)]">Extracted items</p>
                  <span className="text-[10px] text-[var(--text-secondary)]">{item.extraction_source === "email_body" ? "From pasted email table" : "From extracted table"}</span>
                </div>
                <div className="mt-2 space-y-2">
                  {item.extracted_line_items.slice(0, 3).map((row, index) => (
                    <div key={`${item.id}-extract-${index}`} className="rounded-md border border-[var(--border)] px-3 py-2 text-xs">
                      <p className="font-medium">{row.description || row.item_name}</p>
                      <p className="mt-1 text-[var(--text-secondary)]">Qty: {row.quantity ?? "-"} | Unit: {row.unit || "-"} | Rate: {formatExtractedRate(row.rate)}</p>
                    </div>
                  ))}
                  {item.extracted_line_items.length > 3 ? <p className="text-[10px] text-[var(--text-secondary)]">+{item.extracted_line_items.length - 3} more extracted rows</p> : null}
                </div>
              </div>
            ) : null}
            {(attachmentMap[item.id] || []).length ? (
              <div className="mt-2 space-y-2">
                {attachmentMap[item.id].map((attachment) => (
                  <div key={attachment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-xs">
                    <span className="text-[var(--text-secondary)]">{attachment.name}</span>
                    <div className="flex gap-2">
                      <button className="btn-secondary px-2 py-1 text-xs" onClick={() => openAttachment(item, attachment, "inline")}>View</button>
                      <button className="btn-secondary px-2 py-1 text-xs" onClick={() => openAttachment(item, attachment, "attachment")}>Download</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {(() => {
              const isProcessed = item.status === "converted" || item.status === "linked";
              return (
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openThread(item)}>View thread</button>
              {!isProcessed ? <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => openCreateModal(item)}>Create Lead + RFQ</button> : null}
              {!isProcessed ? <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openLinkModal(item)}>Link to Existing Lead</button> : null}
              {!isProcessed ? <button className="btn-secondary px-3 py-1.5 text-xs" onClick={async () => { await inbox.ignore(item.id, {}); toast.success("Ignored"); await reload(); }}>Ignore</button> : null}
              {isProcessed ? <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">{item.status === "converted" ? "Lead + RFQ created" : "Linked to existing lead"}</span> : null}
            </div>
              );
            })()}
          </div>
        ))}
      </div>
      </>
      )}
        </>
      ) : null}

      {threadLoading ? (
        <div className="fixed inset-0 z-50 bg-black/40 p-4">
          <div className="panel mx-auto mt-20 max-w-2xl p-4 text-sm text-[var(--text-secondary)]">Loading thread...</div>
        </div>
      ) : null}

      {threadOpen ? (
        <div className="fixed inset-0 z-50 bg-black/50 p-2 sm:p-4">
          <div className="panel mx-auto flex h-[92vh] w-full max-w-7xl flex-col overflow-hidden">
            <div className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] px-4 py-4 sm:px-6 sm:py-5">
              <div>
                <h3 className="font-semibold">{threadOpen.subject}</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {threadOpen.company_name ? threadOpen.company_name : "Unknown company"} | Original: {threadOpen.original_received_at ? new Date(threadOpen.original_received_at).toLocaleString() : "-"} | Latest: {threadOpen.latest_followup_at ? new Date(threadOpen.latest_followup_at).toLocaleString() : "-"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ai-secondary px-3 py-2" disabled={threadSummaryLoading} onClick={generateThreadSummary}>
                  {threadSummaryLoading ? "Summarising..." : "Generate AI Summary"}
                </button>
                <button className="btn-secondary px-3 py-2" onClick={() => setThreadOpen(null)}>Close</button>
              </div>
            </div>
            <div className="min-h-0 flex-1 px-4 py-4 sm:px-6 sm:py-5">
              {!zoho.has_send_scope ? (
                <div className="mb-3 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                  <p>Demo mail is connected with read-only scope. Connect production Zoho Mail with send access before using live reply sending.</p>
                  <button className="btn-secondary mt-2 px-3 py-1.5 text-xs" onClick={reconnectZohoForSend}>Reconnect Demo Mail</button>
                </div>
              ) : null}
              <div className="grid h-full min-h-0 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.9fr)]">
                <div className="min-h-0 space-y-3 overflow-y-auto pr-1 sm:pr-3">
                  {(threadOpen.thread_messages || []).map((message, index) => (
                    <div key={message.id || message.provider_message_id || `${message.subject || "thread-message"}-${message.received_at || index}-${index}`} className="rounded-md border border-[var(--border)] p-4">
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() =>
                          setExpandedThreadMessages((prev) => ({
                            ...prev,
                            [message.provider_message_id || message.id || index]: !prev[message.provider_message_id || message.id || index]
                          }))
                        }
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium">{index === 0 ? "Original RFQ" : `Reply ${index}`}</p>
                            <p className="text-xs text-[var(--text-secondary)]">{prettifySenderName(message)} - {message.sender_email}</p>
                            {getRepliedStatus(message) ? (
                              <p className="mt-1 text-[11px] text-emerald-300">Replied on {new Date(getRepliedStatus(message).sent_at).toLocaleString()}</p>
                            ) : null}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)]">{message.received_at ? new Date(message.received_at).toLocaleString() : "-"}</p>
                        </div>
                        <p className="mt-2 text-sm font-medium">{message.subject}</p>
                      </button>
                      <p className="mt-3 whitespace-pre-wrap rounded-md bg-white/5 p-3 text-sm leading-6 text-[var(--text-secondary)]">
                        {expandedThreadMessages[message.provider_message_id || message.id || index]
                          ? cleanEmailText(message.content || message.snippet)
                          : cleanEmailText(message.content || message.snippet, { truncate: 420 })}
                      </p>
                      {cleanEmailText(message.content || message.snippet).length > 420 ? (
                        <button
                          type="button"
                          className="mt-2 text-xs text-[var(--primary)] hover:underline"
                          onClick={() =>
                            setExpandedThreadMessages((prev) => ({
                              ...prev,
                              [message.provider_message_id || message.id || index]: !prev[message.provider_message_id || message.id || index]
                            }))
                          }
                        >
                          {expandedThreadMessages[message.provider_message_id || message.id || index] ? "Show less" : "Read full mail"}
                        </button>
                      ) : null}
                      {(message.attachment_filenames || []).length ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {message.attachment_filenames.map((name) => <span key={`${message.id}-${name}`} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">{name}</span>)}
                        </div>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          className="btn-ai-secondary px-2 py-1 text-xs"
                          disabled={!zoho.has_send_scope || replyDraftingKey === getMessageKey(message, index)}
                          onClick={() => generateReplyDraft(message, index)}
                        >
                          {replyDraftingKey === getMessageKey(message, index) ? "Generating..." : "Reply with AI"}
                        </button>
                        <button
                          className="btn-secondary px-2 py-1 text-xs"
                          onClick={() =>
                            setReplyEditors((prev) => ({
                              ...prev,
                              [getMessageKey(message, index)]: {
                                open: !(prev[getMessageKey(message, index)]?.open),
                                instruction: prev[getMessageKey(message, index)]?.instruction || "",
                                to_email: prev[getMessageKey(message, index)]?.to_email || message.sender_email || "",
                                subject: prev[getMessageKey(message, index)]?.subject || message.subject || threadOpen.subject || "Re: RFQ",
                                body: prev[getMessageKey(message, index)]?.body || "",
                                ai_draft: prev[getMessageKey(message, index)]?.ai_draft || ""
                              }
                            }))
                          }
                        >
                          Quick Reply
                        </button>
                      </div>
                      {replyEditors[getMessageKey(message, index)]?.open ? (
                        <div className="mt-3 space-y-2 rounded-md border border-[var(--border)] bg-white/5 p-3">
                          <textarea
                            className="input-ui min-h-16 w-full px-3 py-2 text-xs"
                            placeholder="Tell AI what you want to reply"
                            value={replyEditors[getMessageKey(message, index)]?.instruction || ""}
                            onChange={(e) =>
                              setReplyEditors((prev) => ({
                                ...prev,
                                [getMessageKey(message, index)]: { ...prev[getMessageKey(message, index)], instruction: e.target.value }
                              }))
                            }
                          />
                          <input
                            className="input-ui w-full px-3 py-2 text-xs"
                            placeholder="Recipient email"
                            value={replyEditors[getMessageKey(message, index)]?.to_email || ""}
                            onChange={(e) =>
                              setReplyEditors((prev) => ({
                                ...prev,
                                [getMessageKey(message, index)]: { ...prev[getMessageKey(message, index)], to_email: e.target.value }
                              }))
                            }
                          />
                          <input
                            className="input-ui w-full px-3 py-2 text-xs"
                            placeholder="Subject"
                            value={replyEditors[getMessageKey(message, index)]?.subject || ""}
                            onChange={(e) =>
                              setReplyEditors((prev) => ({
                                ...prev,
                                [getMessageKey(message, index)]: { ...prev[getMessageKey(message, index)], subject: e.target.value }
                              }))
                            }
                          />
                          <textarea
                            className="input-ui min-h-28 w-full px-3 py-2 text-xs"
                            placeholder="Reply body"
                            value={replyEditors[getMessageKey(message, index)]?.body || ""}
                            onChange={(e) =>
                              setReplyEditors((prev) => ({
                                ...prev,
                                [getMessageKey(message, index)]: { ...prev[getMessageKey(message, index)], body: e.target.value }
                              }))
                            }
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="btn-ai-secondary px-2 py-1 text-xs"
                              disabled={!zoho.has_send_scope || replyDraftingKey === getMessageKey(message, index)}
                              onClick={() => generateReplyDraft(message, index)}
                            >
                              {replyDraftingKey === getMessageKey(message, index) ? "Generating..." : "Regenerate AI Reply"}
                            </button>
                            <button
                              className="btn-primary px-2 py-1 text-xs"
                              disabled={!zoho.has_send_scope || replySendingKey === getMessageKey(message, index)}
                              onClick={() => sendReplyNow(message, index)}
                            >
                              {replySendingKey === getMessageKey(message, index) ? "Sending..." : "Send Reply"}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
                <aside className="min-h-0 overflow-y-auto rounded-md border border-[var(--border)] bg-white/5 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--primary)]">AI Thread Summary</p>
                  {!threadSummary ? (
                    <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
                      Generate a concise AI summary of the full email thread to quickly understand the requirement, follow-ups, urgency, and next sales action.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {parseThreadSummarySections(threadSummary).length ? parseThreadSummarySections(threadSummary).map((section) => (
                        <div key={section.title} className="rounded-md border border-cyan-400/25 bg-[linear-gradient(135deg,rgba(24,36,64,0.7),rgba(17,24,39,0.5))] p-3 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.08)]">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-300">{section.title}</p>
                          <div className="my-2 h-px bg-[linear-gradient(90deg,rgba(34,211,238,0.65),rgba(148,163,184,0.1))]" />
                          <p className="whitespace-pre-wrap text-sm leading-6 text-[var(--text-secondary)]">{formatSummarySectionBody(section.body)}</p>
                        </div>
                      )) : (
                        <p className="whitespace-pre-wrap text-sm leading-6 text-[var(--text-secondary)]">{threadSummary}</p>
                      )}
                    </div>
                  )}
                </aside>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
          <div className="panel flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden p-4 sm:p-6">
            <h3 className="font-semibold">Confirm Conversion</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{selected.sender_email} - {selected.subject}</p>
            <div className="mt-3 rounded-md border border-[var(--border)] p-3 text-xs text-[var(--text-secondary)]">
              <p>{selected.company_name ? `Matched company: ${selected.company_name}` : "No matched company"}</p>
              {selected.suggested_deadline ? <p className="mt-1">Suggested deadline: {selected.suggested_deadline}</p> : null}
              {(selected.attachment_filenames || []).length ? <p className="mt-1">Attachments: {selected.attachment_filenames.join(", ")}</p> : <p className="mt-1">Attachments can be imported later.</p>}
            </div>
            {(selected.extracted_line_items || []).length ? (
              <div className="mt-3 rounded-md border border-[var(--border)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--primary)]">Extracted body table</p>
                  <span className="text-[10px] text-[var(--text-secondary)]">{selected.extraction_source === "email_body" ? "Will be used for RFQ item prefill" : selected.extraction_source}</span>
                </div>
                <div className="mt-3 overflow-x-auto rounded-md border border-[var(--border)]">
                  <table className="min-w-full text-xs">
                    <thead className="bg-white/5 text-left">
                      <tr>
                        <th className="px-3 py-2">Description</th>
                        <th className="px-3 py-2">Qty</th>
                        <th className="px-3 py-2">Unit</th>
                        <th className="px-3 py-2">Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.extracted_line_items.map((row, index) => (
                        <tr key={`${selected.id}-modal-item-${index}`} className="border-t border-[var(--border)]">
                          <td className="px-3 py-2">{row.description || row.item_name}</td>
                          <td className="px-3 py-2">{row.quantity ?? "-"}</td>
                          <td className="px-3 py-2">{row.unit || "-"}</td>
                          <td className="px-3 py-2">{formatExtractedRate(row.rate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            <div className="mt-4 flex-1 overflow-y-auto pr-1">
            {mode === "attach_to_existing_lead" ? (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Company</span>
                  <select className="input-ui w-full px-3 py-2" value={form.companyId} onChange={(e) => setForm((p) => ({ ...p, companyId: e.target.value, contactId: "" }))}>
                    <option value="">Select company</option>
                    {companies.items.map((company) => <option key={company.id} value={company.id}>{company.company_name}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Existing lead</span>
                  <select className="input-ui w-full px-3 py-2" value={form.leadId} onChange={(e) => setForm((p) => ({ ...p, leadId: e.target.value }))}>
                    <option value="">Select lead</option>
                    {leads.items
                      .filter((lead) => !form.companyId || lead.company_id === form.companyId)
                      .map((lead) => <option key={lead.id} value={lead.id}>{lead.title}</option>)}
                  </select>
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Company</span>
                  <select className="input-ui w-full px-3 py-2" value={form.companyId} onChange={(e) => setForm((p) => ({ ...p, companyId: e.target.value, contactId: "" }))}>
                    <option value="">Select company</option>
                    {companies.items.map((company) => <option key={company.id} value={company.id}>{company.company_name}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Contact</span>
                  <select className="input-ui w-full px-3 py-2" value={form.contactId} onChange={(e) => setForm((p) => ({ ...p, contactId: e.target.value }))} disabled={!form.companyId || companyContacts.loading}>
                    <option value="">Select contact</option>
                    {modalContacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} - {contact.email}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Lead title</span>
                  <input className="input-ui w-full px-3 py-2" value={form.leadTitle} onChange={(e) => setForm((p) => ({ ...p, leadTitle: e.target.value }))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">RFQ title</span>
                  <input className="input-ui w-full px-3 py-2" value={form.rfqTitle} onChange={(e) => setForm((p) => ({ ...p, rfqTitle: e.target.value }))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">RFQ reference</span>
                  <input className="input-ui w-full px-3 py-2" placeholder="Optional" value={form.rfqReference} onChange={(e) => setForm((p) => ({ ...p, rfqReference: e.target.value }))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Deadline</span>
                  <input className="input-ui w-full px-3 py-2" type="date" value={form.deadline} onChange={(e) => setForm((p) => ({ ...p, deadline: e.target.value }))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Note for lead timeline</span>
                  <textarea className="input-ui min-h-24 w-full px-3 py-2" placeholder="Optional. This will create a note in the Notes section for this lead." value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
                </label>
              </div>
            )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn-secondary px-3 py-2" onClick={() => setSelected(null)}>Cancel</button>
              <button className="btn-primary px-3 py-2" onClick={async () => {
                if (mode === "attach_to_existing_lead") {
                  if (!form.leadId) {
                    toast.error("Select a lead first");
                    return;
                  }
                  await inbox.linkExistingLead(selected.id, form.leadId);
                } else {
                  await inbox.convert(selected.id, { mode, companyId: form.companyId || null, contactId: form.contactId || null, leadTitle: form.leadTitle, rfqTitle: form.rfqTitle, rfqReference: form.rfqReference || null, deadline: form.deadline || null, notes: form.notes || null });
                }
                toast.success("Processed");
                setSelected(null);
                setModalContacts([]);
                await reload();
              }}>Confirm</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
