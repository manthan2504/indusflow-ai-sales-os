"use client";

import Link from "next/link";
import { PriorityBadge } from "@/components/common/priority-badge";
import { StatusBadge } from "@/components/common/status-badge";
import { PhoneWithWhatsApp } from "@/components/common/phone-with-whatsapp";

function HealthDot({ score }) {
  let cls = "bg-[var(--anchor)]";
  if (score === null || score === undefined) cls = "bg-[var(--anchor)]";
  else if (score > 70) cls = "bg-[var(--success)]";
  else if (score >= 40) cls = "bg-[var(--warning)]";
  else cls = "bg-[var(--critical)]";
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${cls}`} />;
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit"
  });
}

export function LeadTable({ leads, onArchive, onDelete }) {
  return (
    <div className="panel table-shell overflow-x-auto">
      <table className="min-w-full divide-y divide-[var(--border)] text-sm">
        <thead className="table-head">
          <tr>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Lead</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Company</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Stage</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Priority</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Contact</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Value</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Health</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Created On</th>
            <th className="px-4 py-3 text-left text-[var(--text-muted-landing)]">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {leads.map((lead) => (
            <tr key={lead.id} className="table-row">
              <td className="px-4 py-3">
                <Link href={`/leads/${lead.id}`} className="font-medium transition hover:text-[var(--accent-teal)] hover:underline">{lead.title}</Link>
              </td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{lead.company_name ?? "-"}</td>
              <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
              <td className="px-4 py-3"><PriorityBadge priority={lead.priority} /></td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">
                <div>{lead.contact_name ?? "-"}</div>
                <PhoneWithWhatsApp phone={lead.contact_phone} />
              </td>
              <td className="chip-mono px-4 py-3 text-[var(--text-secondary)]">{lead.estimated_value ?? "-"}</td>
              <td className="px-4 py-3"><HealthDot score={lead.health_score} /></td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{formatDate(lead.created_at)}</td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <Link href={`/leads/${lead.id}`} className="btn-secondary px-2 py-1 text-xs">
                    Open
                  </Link>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-xs"
                    onClick={() => onArchive?.(lead)}
                  >
                    Archive
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-[var(--critical)]/28 bg-[var(--critical)]/8 px-2 py-1 text-xs text-[var(--critical)] transition hover:bg-[var(--critical)]/12"
                    onClick={() => onDelete?.(lead)}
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
  );
}
