"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

const QUICK_ACTIONS = [
  {
    id: "new-quote",
    label: "New Quote",
    subtitle: "Create a new quotation",
    href: "/quotations/new",
    keywords: ["quote", "quotation", "new quote", "new quotation"]
  },
  {
    id: "new-followup",
    label: "New Follow-up",
    subtitle: "Open follow-ups workspace",
    href: "/followups",
    keywords: ["followup", "follow-up", "task", "reminder"]
  },
  {
    id: "new-rfq",
    label: "RFQ Inbox",
    subtitle: "Review inbound RFQs and convert them",
    href: "/rfq-inbox",
    keywords: ["rfq", "inbox", "inbound rfq"]
  },
  {
    id: "new-company",
    label: "Companies",
    subtitle: "Open company workspace",
    href: "/companies",
    keywords: ["company", "account", "customer"]
  },
  {
    id: "new-vendor",
    label: "Vendors",
    subtitle: "Open vendor workspace",
    href: "/vendors",
    keywords: ["vendor", "supplier"]
  }
];

function groupLabel(label) {
  return String(label ?? "").trim() || "Results";
}

export function CommandPalette({ open, onClose }) {
  const router = useRouter();
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSearchResults([]);
      setActiveIndex(0);
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await apiJson(`/api/search?q=${encodeURIComponent(trimmed)}&limit=6`, {
          token: getStoredToken(),
          signal: controller.signal
        });
        setSearchResults(Array.isArray(data?.results) ? data.results : []);
        setActiveIndex(0);
      } catch (error) {
        if (error?.name !== "AbortError") {
          setSearchResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, query]);

  const filteredActions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return QUICK_ACTIONS;
    return QUICK_ACTIONS.filter((item) =>
      [item.label, item.subtitle, ...item.keywords].some((value) => String(value).toLowerCase().includes(trimmed))
    );
  }, [query]);

  const groupedResults = useMemo(() => {
    const groups = new Map();
    for (const result of searchResults) {
      const key = groupLabel(result.group_label);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(result);
    }
    return Array.from(groups.entries());
  }, [searchResults]);

  const flatItems = useMemo(() => {
    const actionItems = filteredActions.map((item) => ({
      id: `action:${item.id}`,
      type: "action",
      label: item.label,
      subtitle: item.subtitle,
      href: item.href
    }));
    const resultItems = searchResults.map((item) => ({
      id: `result:${item.entity_type}:${item.id}`,
      type: "result",
      label: item.title,
      subtitle: item.subtitle,
      href: item.href
    }));
    return [...actionItems, ...resultItems];
  }, [filteredActions, searchResults]);

  useEffect(() => {
    if (activeIndex >= flatItems.length) {
      setActiveIndex(flatItems.length > 0 ? flatItems.length - 1 : 0);
    }
  }, [activeIndex, flatItems.length]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((current) => (flatItems.length ? (current + 1) % flatItems.length : 0));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((current) => (flatItems.length ? (current - 1 + flatItems.length) % flatItems.length : 0));
        return;
      }
      if (event.key === "Enter" && flatItems[activeIndex]) {
        event.preventDefault();
        router.push(flatItems[activeIndex].href);
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, flatItems, onClose, open, router]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-[rgba(5,8,14,0.48)] backdrop-blur-sm" onClick={onClose}>
      <div className="mx-auto mt-[9vh] w-[min(760px,calc(100vw-2rem))]" onClick={(event) => event.stopPropagation()}>
        <div className="panel overflow-hidden border border-[var(--glass-border-bright)] shadow-[0_32px_90px_rgba(0,0,0,0.32)]">
          <div className="flex items-center gap-3 border-b border-[var(--glass-border)] px-4 py-4">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-[var(--text-soft)]" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search companies, leads, RFQs, quotations, vendors, or type a command..."
              className="w-full bg-transparent text-sm text-[var(--text-strong)] outline-none placeholder:text-[var(--text-dim)]"
            />
            <span className="rounded-full border border-[var(--glass-border)] px-2.5 py-1 text-[10px] text-[var(--text-dim)]">
              ESC
            </span>
          </div>

          <div className="grid gap-0 md:grid-cols-[240px_minmax(0,1fr)]">
            <div className="border-b border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] p-4 md:border-b-0 md:border-r">
              <p className="page-kicker">Quick Actions</p>
              <div className="mt-3 space-y-2">
                {filteredActions.map((item, index) => {
                  const selected = activeIndex === index;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => {
                        router.push(item.href);
                        onClose();
                      }}
                      className={`w-full rounded-[18px] px-3 py-3 text-left transition ${
                        selected
                          ? "bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_92%,transparent)] text-[var(--text-strong)]"
                          : "text-[var(--text-soft)] hover:bg-[color:color-mix(in_srgb,var(--glass-bg)_86%,transparent)]"
                      }`}
                    >
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="mt-1 text-xs text-[var(--text-dim)]">{item.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="max-h-[62vh] overflow-y-auto p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="page-kicker">Search Results</p>
                {loading ? <span className="text-xs text-[var(--text-dim)]">Searching...</span> : null}
              </div>

              {!query.trim() ? (
                <div className="rounded-[22px] border border-dashed border-[var(--glass-border)] px-4 py-8 text-sm text-[var(--text-soft)]">
                  Try “Acme”, “open RFQ”, “new quote”, or “vendor Pune”.
                </div>
              ) : groupedResults.length ? (
                <div className="space-y-4">
                  {groupedResults.map(([label, items]) => (
                    <div key={label}>
                      <p className="mb-2 text-[11px] uppercase tracking-[0.16em] text-[var(--text-dim)]">{label}</p>
                      <div className="space-y-2">
                        {items.map((item) => {
                          const index = flatItems.findIndex((entry) => entry.id === `result:${item.entity_type}:${item.id}`);
                          const selected = activeIndex === index;
                          return (
                            <button
                              key={`${item.entity_type}-${item.id}`}
                              type="button"
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => {
                                router.push(item.href);
                                onClose();
                              }}
                              className={`w-full rounded-[18px] border px-3 py-3 text-left transition ${
                                selected
                                  ? "border-[var(--glass-border-bright)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_92%,transparent)]"
                                  : "border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_86%,transparent)] hover:border-[var(--glass-border-bright)]"
                              }`}
                            >
                              <p className="text-sm font-medium text-[var(--text-strong)]">{item.title}</p>
                              <p className="mt-1 text-xs text-[var(--text-soft)]">{item.subtitle || "Open record"}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-[22px] border border-dashed border-[var(--glass-border)] px-4 py-8 text-sm text-[var(--text-soft)]">
                  No matches found. Try a company name, quote number, RFQ number, vendor, or lead title.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
