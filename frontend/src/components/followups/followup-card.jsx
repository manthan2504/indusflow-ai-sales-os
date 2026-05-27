"use client";

import { useState } from "react";
import { ClockIcon, DotsIcon, FollowupTypeIcon } from "./followup-icons";
import { formatDueLabel, getInitials } from "./followup-utils";

const PRIORITY_CLASSES = {
  urgent: "bg-red-100 text-red-700",
  high: "bg-amber-100 text-amber-700",
  medium: "bg-blue-100 text-blue-700",
  low: "bg-gray-100 text-gray-700"
};

export function FollowupCard({ item, onCompleteClick, onCancel, onDelete, checked = false }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const overdue = item.effective_status === "overdue";
  return (
    <div className={`group panel p-3 ${overdue ? "border-l-4 border-l-[var(--critical)] rounded-l-none" : ""}`}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded border bg-[var(--surface)] text-[11px] font-semibold leading-none transition ${
            checked
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-[var(--border)] text-transparent hover:border-emerald-500/60"
          }`}
          onClick={onCompleteClick}
          aria-label="Complete follow-up"
          title="Mark as complete"
        >
          {checked ? (
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5">
              <path
                d="M3.5 8.5 6.5 11.5 12.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <FollowupTypeIcon type={item.type} className="h-4 w-4 text-[var(--text-secondary)]" />
            <p className="truncate text-sm font-medium">{item.title}</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={`inline-flex items-center gap-1 ${overdue ? "text-[var(--critical)]" : "text-[var(--text-secondary)]"}`}>
              {overdue ? <ClockIcon className="h-3.5 w-3.5" /> : null}
              due {formatDueLabel(item.due_date)}
            </span>
            <span className={`rounded-full px-2 py-0.5 ${PRIORITY_CLASSES[item.priority] ?? PRIORITY_CLASSES.medium}`}>{item.priority}</span>
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--anchor)]/10 text-[10px] font-semibold text-[var(--anchor)]">{getInitials(item.assigned_to_name)}</span>
            {item.contact_person ? <span className="text-[var(--text-secondary)]">Contact: {item.contact_person.name}</span> : null}
          </div>
        </div>
        <div className="relative flex items-center gap-2">
          {["pending", "overdue"].includes(item.effective_status) ? <button type="button" className="text-xs text-[var(--critical)]" onClick={onCancel}>Cancel</button> : null}
          <button type="button" className="text-[var(--text-secondary)] opacity-100 md:opacity-0 md:group-hover:opacity-100" onClick={() => setMenuOpen((prev) => !prev)}>
            <DotsIcon className="h-4 w-4" />
          </button>
          {menuOpen ? (
            <div className="absolute right-0 z-10 mt-1 w-32 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs shadow">
              <button type="button" className="block w-full px-3 py-2 text-left text-[var(--critical)] hover:bg-[var(--background)]" onClick={() => { setMenuOpen(false); onCancel(); }}>Cancel</button>
              <button type="button" className="block w-full px-3 py-2 text-left text-[var(--critical)] hover:bg-[var(--background)]" onClick={() => { setMenuOpen(false); onDelete?.(); }}>Delete</button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

