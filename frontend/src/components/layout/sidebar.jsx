"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";
import { useAuth } from "@/contexts/auth-context";
import { useThemeMode } from "@/hooks/use-theme-mode";

const TOP_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/analytics", label: "Analytics", icon: "analytics" },
  { href: "/settings", label: "Settings", icon: "settings" }
];

const SALES_ITEMS = [
  { href: "/companies", label: "Companies", icon: "companies" },
  { href: "/leads", label: "Leads", icon: "leads" },
  { href: "/notes", label: "Notes", icon: "notes" },
  { href: "/followups", label: "Follow-ups", icon: "followups" },
  { href: "/rfq-inbox", label: "RFQ Inbox", icon: "rfqInbox" },
  { href: "/rfqs", label: "RFQs", icon: "rfqs" },
  { href: "/quotations", label: "Quotations", icon: "quotations" },
  { href: "/invoices", label: "Invoices", icon: "invoices" },
  { href: "/payments-received", label: "Payments Received", icon: "paymentsReceived" },
  { href: "/sent-conversations", label: "Sent Threads", icon: "sent" }
];

const PURCHASE_ITEMS = [
  { href: "/vendors", label: "Vendors", icon: "vendors" },
  { href: "/purchase-orders", label: "Purchase Orders", icon: "purchaseOrders" }
];

function NavIcon({ name, className = "h-[17px] w-[17px]" }) {
  const base = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.7",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  };

  const icons = {
    dashboard: (
      <svg {...base}>
        <path d="M3.5 4.5h7v7h-7zM13.5 4.5h7v5h-7zM13.5 11.5h7v8h-7zM3.5 14.5h7v5h-7z" />
      </svg>
    ),
    analytics: (
      <svg {...base}>
        <path d="M4 19V10M10 19V6M16 19v-4M20 19V4" />
        <path d="M3 19.5h18" />
      </svg>
    ),
    settings: (
      <svg {...base}>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M19.4 15a1.8 1.8 0 0 0 .35 2l.06.06a2 2 0 0 1-2.82 2.82l-.06-.06a1.8 1.8 0 0 0-2-.35 1.8 1.8 0 0 0-1.1 1.63V21a2 2 0 1 1-4 0v-.08a1.8 1.8 0 0 0-1.1-1.63 1.8 1.8 0 0 0-2 .35l-.06.06a2 2 0 0 1-2.82-2.82l.06-.06a1.8 1.8 0 0 0 .35-2 1.8 1.8 0 0 0-1.63-1.1H3a2 2 0 1 1 0-4h.08a1.8 1.8 0 0 0 1.63-1.1 1.8 1.8 0 0 0-.35-2l-.06-.06a2 2 0 0 1 2.82-2.82l.06.06a1.8 1.8 0 0 0 2 .35h.08A1.8 1.8 0 0 0 10.87 3V2.9a2 2 0 1 1 4 0V3a1.8 1.8 0 0 0 1.1 1.63h.08a1.8 1.8 0 0 0 2-.35l.06-.06a2 2 0 0 1 2.82 2.82l-.06.06a1.8 1.8 0 0 0-.35 2v.08A1.8 1.8 0 0 0 22 10.87H22.1a2 2 0 1 1 0 4H22a1.8 1.8 0 0 0-1.63 1.1Z" />
      </svg>
    ),
    companies: (
      <svg {...base}>
        <path d="M4 20h16" />
        <path d="M6 20V7.5L12 4l6 3.5V20" />
        <path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01M9 14.5h.01M12 14.5h.01M15 14.5h.01" />
      </svg>
    ),
    leads: (
      <svg {...base}>
        <path d="M12 3.8 5 7.5v8.8l7 3.9 7-3.9V7.5L12 3.8Z" />
        <path d="M12 8v8M8.5 10 12 12l3.5-2" />
      </svg>
    ),
    notes: (
      <svg {...base}>
        <path d="M6 3.5h9l3 3v14H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" />
        <path d="M15 3.5v3h3M8.5 11h7M8.5 15h5" />
      </svg>
    ),
    followups: (
      <svg {...base}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 8v4.4l2.8 1.8" />
      </svg>
    ),
    rfqInbox: (
      <svg {...base}>
        <path d="M3.5 7h17v10h-17z" />
        <path d="m4 8 8 5 8-5" />
      </svg>
    ),
    rfqs: (
      <svg {...base}>
        <path d="M6 3.5h9l3 3v14H6z" />
        <path d="M15 3.5v3h3M9 10h6M9 14h6M9 18h4" />
      </svg>
    ),
    quotations: (
      <svg {...base}>
        <path d="M6 3.5h9l3 3v14H6z" />
        <path d="M15 3.5v3h3M9 10h6M9 14h6M9 18h3" />
      </svg>
    ),
    invoices: (
      <svg {...base}>
        <path d="M7 3.5h10v17l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2z" />
        <path d="M9 8h6M9 12h6M9 16h4" />
      </svg>
    ),
    paymentsReceived: (
      <svg {...base}>
        <path d="M4 7.5h16v9H4z" />
        <path d="M4 10.5h16" />
        <path d="M8 15.5h3M14 15.5h2.5" />
      </svg>
    ),
    sent: (
      <svg {...base}>
        <path d="M21 3 10 14" />
        <path d="m21 3-7 18-4-8-8-4z" />
      </svg>
    ),
    sales: (
      <svg {...base}>
        <path d="M4 19.5h16" />
        <path d="M7 16V9M12 16V6M17 16v-4" />
      </svg>
    ),
    purchase: (
      <svg {...base}>
        <path d="M6 8h12l-1 10H7L6 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
    ),
    vendors: (
      <svg {...base}>
        <path d="M4 20h16" />
        <path d="M6 20V8h12v12" />
        <path d="M9 12h6M9 15.5h6" />
      </svg>
    ),
    purchaseOrders: (
      <svg {...base}>
        <path d="M6 3.5h9l3 3v14H6z" />
        <path d="M15 3.5v3h3M9 10h6M9 14h6M9 18h4" />
      </svg>
    )
  };

  return icons[name] ?? null;
}

function SidebarItem({ item, active, collapsed, navigating, badge, onNavigate, isDark }) {
  return (
    <Link
      href={item.href}
      onClick={() => onNavigate(item.href)}
      title={collapsed ? item.label : undefined}
      aria-busy={navigating}
      className={`group relative flex items-center rounded-[18px] border px-3 py-2.5 transition ${
        active
          ? isDark
            ? "border-[rgba(0,201,167,0.22)] bg-[rgba(0,201,167,0.12)] text-[var(--text-strong)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            : "border-[rgba(15,174,150,0.18)] bg-[rgba(15,174,150,0.08)] text-[var(--text-strong)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
          : isDark
            ? "border-transparent bg-transparent text-[var(--text-soft)] hover:border-white/8 hover:bg-white/[0.04] hover:text-[var(--text-strong)]"
            : "border-transparent bg-transparent text-[var(--text-soft)] hover:border-[rgba(17,24,39,0.07)] hover:bg-white/60 hover:text-[var(--text-strong)]"
      } ${collapsed ? "justify-center px-2.5" : "gap-3"}`}
    >
      {active ? (
        <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-[var(--accent-teal)] shadow-[0_0_12px_rgba(0,201,167,0.45)]" />
      ) : null}

      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border transition ${
          active
            ? isDark
              ? "border-[rgba(0,201,167,0.16)] bg-[rgba(255,255,255,0.08)] text-[var(--accent-teal)]"
              : "border-[rgba(15,174,150,0.12)] bg-white/88 text-[var(--accent-teal)]"
            : isDark
              ? "border-white/8 bg-white/[0.03] text-[rgba(205,220,245,0.74)] group-hover:text-[var(--text-strong)]"
              : "border-[rgba(17,24,39,0.07)] bg-white/72 text-[rgba(70,92,124,0.78)] group-hover:text-[var(--text-strong)]"
        }`}
      >
        <NavIcon name={item.icon} />
      </span>

      {!collapsed ? (
        <>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
          {badge ? (
            <span className="inline-flex rounded-full border border-[rgba(255,125,125,0.18)] bg-[rgba(255,125,125,0.12)] px-2 py-0.5 text-[10px] font-medium text-[rgba(255,186,186,0.96)]">
              {badge}
            </span>
          ) : null}
        </>
      ) : null}
    </Link>
  );
}

function SectionToggle({ label, icon, open, active, collapsed, onToggle, isDark }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={collapsed ? label : undefined}
      className={`group flex w-full items-center rounded-[18px] border px-3 py-2.5 transition ${
        active
          ? isDark
            ? "border-[rgba(61,142,245,0.16)] bg-[rgba(61,142,245,0.08)] text-[var(--text-strong)]"
            : "border-[rgba(47,111,228,0.14)] bg-[rgba(47,111,228,0.06)] text-[var(--text-strong)]"
          : isDark
            ? "border-transparent text-[var(--text-soft)] hover:border-white/8 hover:bg-white/[0.04] hover:text-[var(--text-strong)]"
            : "border-transparent text-[var(--text-soft)] hover:border-[rgba(17,24,39,0.07)] hover:bg-white/60 hover:text-[var(--text-strong)]"
      } ${collapsed ? "justify-center px-2.5" : "gap-3"}`}
    >
      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border transition ${
          active
            ? isDark
              ? "border-[rgba(61,142,245,0.16)] bg-white/[0.08] text-[var(--accent-blue)]"
              : "border-[rgba(47,111,228,0.14)] bg-white/88 text-[var(--accent-blue)]"
            : isDark
              ? "border-white/8 bg-white/[0.03] text-[rgba(205,220,245,0.74)] group-hover:text-[var(--text-strong)]"
              : "border-[rgba(17,24,39,0.07)] bg-white/72 text-[rgba(70,92,124,0.78)] group-hover:text-[var(--text-strong)]"
        }`}
      >
        <NavIcon name={icon} />
      </span>

      {!collapsed ? (
        <>
          <span className="flex-1 text-left text-sm font-medium">{label}</span>
          <span
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-soft)] transition-transform ${
              isDark ? "border border-white/8 bg-white/[0.03]" : "border border-[rgba(17,24,39,0.07)] bg-white/72"
            } ${
              open ? "rotate-0" : "-rotate-90"
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
              <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </>
      ) : null}
    </button>
  );
}

export function Sidebar() {
  const { user } = useAuth();
  const { isDark } = useThemeMode();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
  const [overdueCount, setOverdueCount] = useState(0);
  const [salesOpen, setSalesOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [navigatingHref, setNavigatingHref] = useState("");
  const fromInvoices = searchParams.get("from") === "invoices";
  const isAccountant = user?.role === "accountant";

  const visibleTopItems = isAccountant ? [] : TOP_NAV_ITEMS;
  const visibleSalesItems = isAccountant ? [{ href: "/invoices", label: "Invoices", icon: "invoices" }, { href: "/payments-received", label: "Payments Received", icon: "paymentsReceived" }] : SALES_ITEMS;
  const visiblePurchaseItems = isAccountant ? [{ href: "/purchase-orders", label: "Purchase Orders", icon: "purchaseOrders" }] : PURCHASE_ITEMS;

  function isItemActive(href) {
    if (href === "/invoices") {
      return pathname.startsWith("/invoices") || (fromInvoices && pathname.startsWith("/quotations/"));
    }
    if (href === "/quotations") {
      return pathname.startsWith("/quotations") && !(fromInvoices && pathname.startsWith("/quotations/"));
    }
    if (href === "/payments-received") {
      return pathname.startsWith("/payments-received");
    }
    return pathname.startsWith(href);
  }

  const salesActive = visibleSalesItems.some((item) => isItemActive(item.href));
  const purchaseActive = visiblePurchaseItems.some((item) => isItemActive(item.href));

  const fullName = String(user?.fullName ?? user?.full_name ?? user?.name ?? "").trim();
  const firstName = fullName ? fullName.split(/\s+/)[0] : "Operator";
  const roleLabel = isAccountant ? "Finance Control" : "Sales Command";

  const initials = useMemo(() => {
    if (!fullName) return "EA";
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [fullName]);

  useEffect(() => {
    setNavigatingHref("");
  }, [pathname]);

  useEffect(() => {
    const links = [...visibleTopItems, ...visibleSalesItems, ...visiblePurchaseItems];
    links.forEach((item) => router.prefetch(item.href));
  }, [router, visiblePurchaseItems, visibleSalesItems, visibleTopItems]);

  useEffect(() => {
    let mounted = true;

    async function loadCounts() {
      try {
        const overdue = await apiJson("/api/followups?assigned_to=me&status=overdue", { token: getStoredToken() });
        if (!mounted) return;
        setOverdueCount(overdue.length);
      } catch {
        if (mounted) setOverdueCount(0);
      }
    }

    void loadCounts();
    const timer = window.setInterval(() => {
      void loadCounts();
    }, 60000);

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        void loadCounts();
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <aside
      className={`sticky top-4 z-20 hidden h-[calc(100vh-2rem)] shrink-0 flex-col rounded-[30px] p-4 backdrop-blur-2xl transition-all duration-300 lg:flex ${
        isDark
          ? "border border-white/8 bg-[rgba(7,9,14,0.84)] shadow-[0_24px_70px_rgba(0,0,0,0.24)]"
          : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.88),rgba(248,242,233,0.82))] shadow-[0_24px_70px_rgba(15,23,42,0.08)]"
      } ${
        collapsed ? "w-[96px]" : "w-[320px]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        {!collapsed ? (
          <div className="flex items-center gap-3">
          <div className={`flex h-11 w-11 items-center justify-center rounded-[16px] ${
            isDark
              ? "border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
              : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(246,240,230,0.88))] shadow-[inset_0_1px_0_rgba(255,255,255,0.92)]"
          }`}>
            <span className="text-sm font-semibold tracking-[0.08em] text-[var(--text-strong)]">E</span>
          </div>
            <div>
              <p className="mono-label">ENCON AI</p>
              <h2 className="mt-1 text-[15px] font-medium text-[var(--text-strong)]">Industrial Sales OS</h2>
            </div>
          </div>
        ) : (
          <div className={`mx-auto flex h-11 w-11 items-center justify-center rounded-[16px] ${
            isDark
              ? "border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
              : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(246,240,230,0.88))] shadow-[inset_0_1px_0_rgba(255,255,255,0.92)]"
          }`}>
            <span className="text-sm font-semibold tracking-[0.08em] text-[var(--text-strong)]">E</span>
          </div>
        )}

        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed((prev) => !prev)}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-soft)] transition hover:text-[var(--text-strong)] ${
            isDark ? "border border-white/10 bg-white/[0.04]" : "border border-[rgba(17,24,39,0.08)] bg-white/76"
          }`}
        >
          <span className="flex flex-col gap-1">
            <span className="h-0.5 w-4 rounded-full bg-current" />
            <span className="h-0.5 w-4 rounded-full bg-current" />
            <span className="h-0.5 w-4 rounded-full bg-current" />
          </span>
        </button>
      </div>

      {!collapsed ? (
        <div className={`mt-5 rounded-[22px] p-4 ${
          isDark
            ? "border border-white/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0.03))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.9),rgba(248,242,233,0.78))] shadow-[inset_0_1px_0_rgba(255,255,255,0.86)]"
        }`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-sm font-semibold text-[var(--text-strong)]">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--text-strong)]">{firstName}</p>
              <p className="mt-1 text-xs text-[var(--text-soft)]">{roleLabel}</p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex-1 overflow-y-auto pr-1">
        {visibleTopItems.length ? (
          <div className="space-y-2">
            {!collapsed ? <p className="mono-label px-2">Core</p> : null}
            {visibleTopItems.map((item) => (
              <SidebarItem
                key={item.href}
                item={item}
                active={isItemActive(item.href)}
                collapsed={collapsed}
                navigating={navigatingHref === item.href}
                onNavigate={setNavigatingHref}
                isDark={isDark}
              />
            ))}
          </div>
        ) : null}

        <div className={`${visibleTopItems.length ? "mt-6" : "mt-2"} space-y-2`}>
          {!collapsed ? <p className="mono-label px-2">Sales</p> : null}
          <SectionToggle
            label="Sales Workspace"
            icon="sales"
            open={salesOpen}
            active={salesActive}
            collapsed={collapsed}
            onToggle={() => setSalesOpen((prev) => !prev)}
            isDark={isDark}
          />
          {!collapsed && salesOpen ? (
            <div className="space-y-2 pl-3">
              {visibleSalesItems.map((item) => (
                <SidebarItem
                  key={item.href}
                  item={item}
                  active={isItemActive(item.href)}
                  collapsed={false}
                  navigating={navigatingHref === item.href}
                  badge={item.href === "/followups" && overdueCount > 0 ? overdueCount : null}
                  onNavigate={setNavigatingHref}
                  isDark={isDark}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div className="mt-6 space-y-2">
          {!collapsed ? <p className="mono-label px-2">Purchase</p> : null}
          <SectionToggle
            label="Purchase Control"
            icon="purchase"
            open={purchaseOpen}
            active={purchaseActive}
            collapsed={collapsed}
            onToggle={() => setPurchaseOpen((prev) => !prev)}
            isDark={isDark}
          />
          {!collapsed && purchaseOpen ? (
            <div className="space-y-2 pl-3">
              {visiblePurchaseItems.map((item) => (
                <SidebarItem
                  key={item.href}
                  item={item}
                  active={isItemActive(item.href)}
                  collapsed={false}
                  navigating={navigatingHref === item.href}
                  onNavigate={setNavigatingHref}
                  isDark={isDark}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {!collapsed ? (
        <div className={`mt-5 rounded-[22px] p-4 ${
          isDark
            ? "border border-white/8 bg-[rgba(255,255,255,0.04)]"
            : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.88),rgba(248,242,233,0.8))]"
        }`}>
          <p className="mono-label">Live Signal</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-[var(--text-soft)]">Overdue follow-ups</span>
            <span className="rounded-full border border-[rgba(255,125,125,0.18)] bg-[rgba(255,125,125,0.12)] px-2.5 py-1 text-xs font-medium text-[rgba(255,186,186,0.96)]">
              {overdueCount}
            </span>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
