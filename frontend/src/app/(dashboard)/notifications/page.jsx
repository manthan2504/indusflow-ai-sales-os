"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityFeedSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { useNotifications } from "@/hooks/use-notifications";

const SECTIONS = [
  { key: "urgent", label: "Urgent", border: "border-red-500", dot: "bg-red-500" },
  { key: "high", label: "High", border: "border-amber-500", dot: "bg-amber-500" },
  { key: "medium", label: "Medium", border: "border-blue-500", dot: "bg-blue-500" },
  { key: "low", label: "Low", border: "border-blue-500", dot: "bg-blue-500" }
];

function getRelativeText(notification) {
  if (notification.type === "followup_today") return "due today";
  if (notification.type === "followup_tomorrow") return "due tomorrow";
  const created = new Date(notification.created_sort_key);
  const now = new Date();
  const diffDays = Math.max(0, Math.floor((now.getTime() - created.getTime()) / (24 * 60 * 60 * 1000)));
  if (notification.type === "followup_overdue" || notification.type === "rfq_deadline_missed") {
    return `${diffDays || 1} day${diffDays === 1 ? "" : "s"} overdue`;
  }
  if (notification.type.includes("expiring") || notification.type.includes("deadline_soon")) {
    const dueDays = Math.max(0, Math.ceil((created.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
    return dueDays === 0 ? "due today" : `due in ${dueDays} day${dueDays === 1 ? "" : "s"}`;
  }
  return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
}

export default function NotificationsPage() {
  usePageTitle("Reminder Center | IndusFlow AI Sales OS");
  const { notifications, unread_count, loading, error, busyKeys, dismissingAll, fetchAll, dismiss, dismissAll } = useNotifications();
  const [open, setOpen] = useState({ urgent: false, high: false, medium: false, low: false });

  const refreshNotifications = useCallback(async () => {
    await fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    void refreshNotifications().catch(() => {});
  }, [refreshNotifications]);

  useRefreshOnReturn(refreshNotifications);

  const grouped = useMemo(() => {
    return SECTIONS.map((section) => ({
      ...section,
      items: notifications.filter((n) => n.priority === section.key)
    }));
  }, [notifications]);

  useEffect(() => {
    setOpen((prev) => {
      const next = { ...prev };
      grouped.forEach((group) => {
        if (prev[group.key] === false && group.items.length > 0) {
          next[group.key] = true;
        }
      });
      return next;
    });
  }, [grouped]);

  const allEmpty = grouped.every((group) => group.items.length === 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">Reminder Center</h1>
          <span className="rounded-full bg-[var(--panel)] px-2 py-0.5 text-sm text-[var(--text-secondary)]">{unread_count}</span>
        </div>
        <button type="button" disabled={dismissingAll} onClick={() => void dismissAll()} className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-50">
          {dismissingAll ? "Dismissing..." : "Dismiss all"}
        </button>
      </div>
      {error ? (
        <div className="rounded-md border border-[var(--critical)]/40 bg-[var(--critical)]/10 px-3 py-2 text-sm text-[var(--critical)]">
          <div className="flex items-center justify-between gap-3">
            <span>Failed to sync reminders.</span>
            <button type="button" onClick={() => void fetchAll()} className="underline">Retry</button>
          </div>
        </div>
      ) : null}
      {loading ? <ActivityFeedSkeleton /> : null}

      {grouped.map((section) => (
        <div key={section.key} className="panel overflow-hidden">
          <button
            type="button"
            className="flex w-full items-center justify-between border-b border-[var(--border)] px-4 py-3 text-left"
            onClick={() => setOpen((prev) => ({ ...prev, [section.key]: !prev[section.key] }))}
          >
            <span className="font-semibold">{section.label}</span>
            <span className="text-sm text-[var(--text-secondary)]">{section.items.length}</span>
          </button>
          {open[section.key] ? (
            <div className="space-y-2 p-3">
              {section.items.map((item) => (
                <div key={item.notification_key} className={`rounded-md border-l-4 ${section.border} border border-[var(--border)] bg-[var(--background)] p-3`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${section.dot}`} />
                        <p className="font-semibold">{item.title}</p>
                      </div>
                      <p className="text-sm text-[var(--text-secondary)]">{item.message}</p>
                      <Link href={item.link} className="text-sm text-[var(--accent)] hover:underline">{item.entity_name}</Link>
                      <p className="text-xs text-[var(--text-secondary)]">{getRelativeText(item)}</p>
                    </div>
                    <button type="button" disabled={Boolean(busyKeys[item.notification_key])} onClick={() => void dismiss(item.notification_key)} className="btn-secondary px-2 py-1 text-xs disabled:opacity-50">
                      {busyKeys[item.notification_key] ? "..." : "Dismiss"}
                    </button>
                  </div>
                </div>
              ))}
              {!section.items.length ? <p className="px-2 py-4 text-sm text-[var(--text-secondary)]">All clear.</p> : null}
            </div>
          ) : null}
        </div>
      ))}

      {allEmpty ? (
        <div className="panel flex flex-col items-center justify-center gap-2 p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">✓</div>
          <p className="text-base font-medium">You are all caught up</p>
          <p className="text-sm text-[var(--text-secondary)]">No pending reminders right now - check back after your next follow-ups are due</p>
        </div>
      ) : null}
    </section>
  );
}


