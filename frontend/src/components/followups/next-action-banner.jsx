"use client";

import Link from "next/link";
import { formatDueLabel, getPriorityWeight } from "./followup-utils";

function pickNext(followups) {
  const active = followups.filter((item) => item.status === "pending");
  return active.sort((a, b) => {
    if (a.due_date !== b.due_date) return String(a.due_date).localeCompare(String(b.due_date));
    return getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
  })[0] ?? null;
}

export function NextActionBanner({ leadId, followups, onAddClick }) {
  const next = pickNext(followups);
  if (!next) {
    return (
      <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
        No follow-up scheduled. <button type="button" className="underline" onClick={onAddClick}>Add</button>
      </div>
    );
  }
  return (
    <Link href={`/leads/${leadId}?tab=followups`} className="mb-3 block rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm">
      Next action: <span className="font-medium">{next.title}</span> - due {formatDueLabel(next.due_date)} ({next.priority})
    </Link>
  );
}