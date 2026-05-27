"use client";

import Link from "next/link";

function formatWhen(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

const typeLabel = {
  company_created: "Company",
  lead_created: "Lead",
  stage_changed: "Stage",
  contact: "Contact",
  lead: "Lead",
  note: "Note",
  note_logged: "Logged Note",
  followup: "Follow-up",
  followup_outcome: "Follow-up",
  rfq: "RFQ",
  rfq_converted: "RFQ Conversion",
  quotation: "Quotation",
  quotation_sent: "Quote Sent",
  quotation_expired: "Quote Expired",
  email_received: "Email Received",
  email_sent: "Email Sent",
  document: "Document"
};

export function ActivityTimeline({ items = [], emptyText = "No activity yet." }) {
  if (!items.length) {
    return <p className="text-sm text-[var(--text-secondary)]">{emptyText}</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={`${item.event_type}-${item.entity_id}-${item.event_at}`} className="border-l border-[var(--border)] pl-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
              {typeLabel[item.event_type] ?? item.event_type}
            </span>
            {item.meta?.lead_title ? <span className="text-xs text-[var(--text-secondary)]">{item.meta.lead_title}</span> : null}
            <span className="text-xs text-[var(--text-secondary)]">{formatWhen(item.event_at)}</span>
          </div>
          <p className="mt-1 text-sm font-medium">{item.title ?? "-"}</p>
          {item.subtitle ? <p className="text-xs text-[var(--text-secondary)]">{item.subtitle}</p> : null}
          {item.meta?.sender_email ? <p className="mt-1 text-xs text-[var(--text-secondary)]">From: {item.meta.sender_email}</p> : null}
          {item.meta?.total_amount ? <p className="mt-1 text-xs text-[var(--text-secondary)]">Value: {formatAmount(item.meta.total_amount)}</p> : null}
          {getHref(item) ? (
            <Link href={getHref(item)} className="mt-2 inline-flex text-xs text-[var(--primary)]">
              Open {typeLabel[item.event_type] ?? "record"}
            </Link>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function formatAmount(value) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return String(value);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(amount);
}

function getHref(item) {
  if (item.event_type === "lead" || item.event_type === "lead_created") return `/leads/${item.entity_id}`;
  if (item.event_type === "rfq") return `/rfqs/${item.entity_id}`;
  if (item.event_type === "rfq_converted" && item.meta?.rfq_id) return `/rfqs/${item.meta.rfq_id}`;
  if (item.event_type === "quotation") return `/quotations/${item.entity_id}`;
  if (item.event_type === "quotation_sent" || item.event_type === "quotation_expired") return `/quotations/${item.entity_id}`;
  if (item.event_type === "email_sent" && item.meta?.quotation_id) return `/quotations/${item.meta.quotation_id}`;
  if (item.event_type === "email_received" && item.meta?.rfq_id) return `/rfqs/${item.meta.rfq_id}`;
  if (["note", "followup", "note_logged", "followup_outcome"].includes(item.event_type) && item.meta?.lead_id) return `/leads/${item.meta.lead_id}`;
  return null;
}
