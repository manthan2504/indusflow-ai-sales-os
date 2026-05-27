"use client";

import Link from "next/link";

const statusCls = {
  received: "border border-[rgba(47,111,228,0.18)] bg-[rgba(47,111,228,0.1)] text-[var(--accent-blue)]",
  under_review: "border border-[rgba(139,92,246,0.18)] bg-[rgba(139,92,246,0.1)] text-[rgb(139,92,246)]",
  quoted: "border border-[rgba(217,145,26,0.2)] bg-[rgba(217,145,26,0.12)] text-[var(--accent-amber)]",
  negotiation: "border border-[rgba(249,115,22,0.18)] bg-[rgba(249,115,22,0.1)] text-[rgb(249,115,22)]",
  won: "border border-[rgba(16,185,129,0.18)] bg-[rgba(16,185,129,0.1)] text-[rgb(16,185,129)]",
  lost: "border border-[rgba(239,68,68,0.18)] bg-[rgba(239,68,68,0.1)] text-[rgb(239,68,68)]",
  cancelled: "border border-[rgba(100,116,139,0.16)] bg-[rgba(100,116,139,0.08)] text-[var(--text-soft)]"
};

function inr(v) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(v || 0)); }

export function RFQCard({ rfq, menuOpen = false, onOpenMenu, onCloseMenu, onDelete }) {
  return <Link href={`/rfqs/${rfq.id}`} className="panel block p-5 transition hover:-translate-y-0.5"><div className="flex items-start justify-between gap-4"><div><p className="page-kicker">RFQ</p><h3 className="mt-2 text-base font-semibold text-[var(--text-strong)]">{rfq.title}</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">{rfq.rfq_number || "No customer RFQ ref"}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusCls[rfq.status] || statusCls.received}`}>{String(rfq.status).replace("_", " ")}</span></div><div className="mt-4 flex items-center justify-between text-sm"><p className={rfq.deadline_urgency ? "text-[var(--critical)]" : "text-[var(--text-secondary)]"}>{rfq.submission_deadline || "No deadline"} {rfq.deadline_urgency ? "• urgent" : ""}</p><p className="font-medium text-[var(--text-strong)]">{inr(rfq.total_estimated_value)}</p></div><div className="mt-3 flex items-center justify-between"><span className="chip-mono rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-[var(--text-soft)]">Quotations: {rfq.quotation_count ?? 0}</span><div className="relative"><button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (menuOpen) onCloseMenu?.(); else onOpenMenu?.(rfq); }}>More</button>{menuOpen ? <div className="absolute right-0 z-20 mt-1 w-36 rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface)] p-1 shadow-lg backdrop-blur-xl"><button type="button" className="w-full rounded-[10px] px-2 py-1.5 text-left text-xs text-[var(--critical)] transition hover:bg-[var(--glass-bg)]" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete?.(rfq); }}>Delete RFQ</button></div> : null}</div></div></Link>;
}
