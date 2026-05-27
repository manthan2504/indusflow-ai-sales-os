"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNotifications } from "@/hooks/use-notifications";
import { useThemeMode } from "@/hooks/use-theme-mode";

const GROUPS = [
  { key: "urgent", label: "Urgent", border: "border-red-500", dot: "bg-red-500" },
  { key: "high", label: "High", border: "border-amber-500", dot: "bg-amber-500" },
  { key: "medium", label: "Medium", border: "border-blue-500", dot: "bg-blue-500" }
];

function groupKey(priority) {
  if (priority === "urgent") return "urgent";
  if (priority === "high") return "high";
  return "medium";
}

export function NotificationBell() {
  const router = useRouter();
  const { isDark } = useThemeMode();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const { notifications, unread_count, loading, error, busyKeys, dismissingAll, fetchAll, dismiss, dismissAll } = useNotifications();

  useEffect(() => {
    function onClickOutside(event) {
      if (!wrapperRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      void fetchAll().catch(() => {});
    }
  }, [open, fetchAll]);

  const grouped = useMemo(() => {
    const top = notifications.slice(0, 10);
    return GROUPS.map((group) => ({
      ...group,
      items: top.filter((item) => groupKey(item.priority) === group.key)
    })).filter((group) => group.items.length > 0);
  }, [notifications]);

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          router.push("/notifications");
        }}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${
          isDark
            ? "border border-white/10 bg-white/[0.04] text-[var(--text-strong)] hover:border-white/14"
            : "border border-[rgba(17,24,39,0.08)] bg-white/78 text-[var(--text-strong)] shadow-[inset_0_1px_0_rgba(255,255,255,0.82)] hover:border-[rgba(17,24,39,0.12)]"
        }`}
        aria-label="Notifications"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 10.5a4.5 4.5 0 1 1 9 0c0 4.2 1.8 5.7 1.8 5.7H5.7s1.8-1.5 1.8-5.7Z" />
          <path d="M10 18.5a2.3 2.3 0 0 0 4 0" />
          <path d="M18.5 6.5h3M20 5v3" />
        </svg>
        {unread_count > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[linear-gradient(180deg,#ff6b6b,#ef4444)] px-1 text-[10px] font-semibold text-white shadow-[0_0_14px_rgba(239,68,68,0.28)]">
            {unread_count > 9 ? "9+" : unread_count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className={`absolute right-0 z-[90] mt-2 min-h-[160px] w-[360px] rounded-[22px] p-3 shadow-xl backdrop-blur-2xl ${
            isDark
              ? "border border-white/10 bg-[rgba(10,14,24,0.92)]"
              : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(248,242,233,0.92))]"
          }`}
        >
          {loading ? (
            <div className="mb-2 rounded-md border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_84%,transparent)] px-2 py-1.5 text-xs text-[var(--text-secondary)]">
              Loading reminders...
            </div>
          ) : null}
          {error ? (
            <div className="mb-2 rounded-md border border-[var(--critical)]/40 bg-[var(--critical)]/10 px-2 py-1.5 text-xs text-[var(--critical)]">
              <div className="flex items-center justify-between gap-2">
                <span className="line-clamp-2">Could not sync reminders.</span>
                <button type="button" onClick={() => void fetchAll()} className="underline">
                  Retry
                </button>
              </div>
            </div>
          ) : null}
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {grouped.map((group) => (
              <div
                key={group.key}
                className={`rounded-lg border-l-4 p-2 ${
                  isDark ? `${group.border} bg-white/[0.04]` : `${group.border} bg-white/72`
                }`}
              >
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{group.label}</p>
                <div className="space-y-2">
                  {group.items.map((item) => (
                    <div
                      key={item.notification_key}
                      className={`rounded-md p-2 ${
                        isDark
                          ? "border border-white/8 bg-[rgba(7,9,14,0.72)]"
                          : "border border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.86)]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex gap-2">
                          <span className={`mt-1.5 h-2 w-2 rounded-full ${group.dot}`} />
                          <div>
                            <p className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</p>
                            <p className="text-xs text-[var(--text-secondary)]">{item.message}</p>
                            <Link href={item.link} onClick={() => setOpen(false)} className="text-xs text-[var(--text-secondary)] underline underline-offset-2">
                              {item.entity_name}
                            </Link>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(busyKeys[item.notification_key])}
                          onClick={() => void dismiss(item.notification_key)}
                          className="text-xs text-[var(--text-secondary)] disabled:opacity-50"
                        >
                          {busyKeys[item.notification_key] ? "..." : "x"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {!grouped.length ? <p className="p-4 text-center text-sm text-[var(--text-secondary)]">No pending reminders.</p> : null}
          </div>
          <div className={`mt-3 flex items-center justify-between pt-2 text-sm ${isDark ? "border-t border-white/8" : "border-t border-[rgba(17,24,39,0.08)]"}`}>
            <Link href="/notifications" onClick={() => setOpen(false)} className="text-[var(--accent-blue)] hover:underline">
              See all reminders
            </Link>
            <button type="button" disabled={dismissingAll} onClick={() => void dismissAll()} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50">
              {dismissingAll ? "Dismissing..." : "Dismiss all"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push("/notifications");
            }}
            className="btn-secondary mt-3 w-full px-3 py-2 text-sm"
          >
            Open Reminder Center
          </button>
        </div>
      ) : null}
    </div>
  );
}
