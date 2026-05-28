"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { NotificationBell } from "./notification-bell";
import { CommandPalette } from "./command-palette";
import { useThemeMode } from "@/hooks/use-theme-mode";

const DESKTOP_NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" }
];

const MOBILE_NAV = [
  "/dashboard",
  "/companies",
  "/leads",
  "/notes",
  "/followups",
  "/rfqs",
  "/quotations",
  "/invoices",
  "/payments-received",
  "/sent-conversations",
  "/vendors",
  "/purchase-orders",
  "/analytics",
  "/settings"
];

function ThemeToggle({ theme, onToggle }) {
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`relative inline-flex h-11 w-[92px] items-center rounded-full px-1.5 backdrop-blur-2xl transition ${
        isDark
          ? "border border-white/10 bg-white/[0.04] hover:border-white/14"
          : "border border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.82)] shadow-[inset_0_1px_0_rgba(255,255,255,0.82)] hover:border-[rgba(17,24,39,0.12)]"
      }`}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <motion.span
        animate={{ x: isDark ? 0 : 40 }}
        transition={{ type: "spring", stiffness: 320, damping: 28, mass: 0.8 }}
        className="absolute left-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.16),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_20px_rgba(8,12,22,0.18)]"
      >
        {isDark ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-[rgba(255,214,110,0.96)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3.4" />
            <path d="M12 2.5v2.4M12 19.1v2.4M21.5 12h-2.4M4.9 12H2.5M18.7 5.3l-1.7 1.7M7 17l-1.7 1.7M18.7 18.7L17 17M7 7L5.3 5.3" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-[rgba(214,226,246,0.94)]" fill="currentColor">
            <path d="M20.2 14.1A8.5 8.5 0 0 1 9.9 3.8a.55.55 0 0 0-.73-.63A9.5 9.5 0 1 0 20.85 14.8a.55.55 0 0 0-.65-.7Z" />
          </svg>
        )}
      </motion.span>

      <span className="relative z-10 flex w-full items-center justify-between px-1">
        {!isDark ? (
          <span className="text-[rgba(255,183,77,0.82)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3.4" />
              <path d="M12 2.5v2.4M12 19.1v2.4M21.5 12h-2.4M4.9 12H2.5M18.7 5.3l-1.7 1.7M7 17l-1.7 1.7M18.7 18.7L17 17M7 7L5.3 5.3" />
            </svg>
          </span>
        ) : (
          <span />
        )}
        {isDark ? (
          <span className="text-[rgba(214,226,246,0.78)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <path d="M14.78 3.3a.75.75 0 0 0-.96.9 8.33 8.33 0 0 1-10.27 10.27.75.75 0 0 0-.9.96A9.74 9.74 0 1 0 14.78 3.3Z" />
            </svg>
          </span>
        ) : (
          <span />
        )}
      </span>
    </button>
  );
}

export function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [hoveredKey, setHoveredKey] = useState(null);
  const { theme, isDark, toggleTheme } = useThemeMode();
  const isAccountant = user?.role === "accountant";
  const navItems = isAccountant ? [{ href: "/invoices", label: "Invoices" }, { href: "/payments-received", label: "Payments" }, { href: "/purchase-orders", label: "Purchase" }] : DESKTOP_NAV;
  const mobileNavItems = isAccountant ? ["/invoices", "/payments-received", "/purchase-orders"] : MOBILE_NAV;

  const userInitials = useMemo(() => {
    const fullName = String(user?.fullName ?? user?.full_name ?? user?.name ?? "").trim();
    if (fullName) {
      const parts = fullName.split(/\s+/).filter(Boolean);
      if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    const email = String(user?.email ?? "").trim();
    return email ? email.slice(0, 1).toUpperCase() : "U";
  }, [user?.email, user?.fullName, user?.full_name, user?.name]);

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="sticky top-5 z-40 px-3 sm:px-4 lg:px-6">
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <div
        className={`mx-auto flex max-w-[1400px] items-center justify-between gap-3 rounded-full px-3 py-2 sm:px-4 ${
          isDark
            ? "glass glass-elevated border-white/8 shadow-[0_18px_48px_rgba(0,0,0,0.18)]"
            : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.9),rgba(247,241,232,0.82))] shadow-[0_18px_48px_rgba(15,23,42,0.08)] backdrop-blur-2xl"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition lg:hidden ${
              isDark
                ? "border border-white/10 bg-white/[0.04] text-[var(--text-soft)] hover:text-[var(--text-strong)]"
                : "border border-[rgba(17,24,39,0.08)] bg-white/75 text-[rgba(32,49,74,0.72)] hover:text-[var(--text-strong)]"
            }`}
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation menu"
          >
            <span className="text-lg leading-none">≡</span>
          </button>

          <div className="flex items-center gap-3 rounded-full px-2 py-1.5">
            <span className="truncate text-sm font-medium tracking-[0.02em] text-[var(--text-strong)]">IndusFlow AI</span>
          </div>
        </div>

        <nav className="hidden items-center gap-1 md:flex" onMouseLeave={() => setHoveredKey(null)}>
          {navItems.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onMouseEnter={() => setHoveredKey(item.href)}
                className={`relative rounded-full px-4 py-2 text-[13px] transition ${
                  active ? "text-[var(--text-strong)]" : "text-[rgba(200,215,240,0.62)] hover:text-[var(--text-strong)]"
                }`}
              >
                {hoveredKey === item.href || active ? (
                  <motion.span
                    layoutId="dashboard-navbar-hover"
                    className={`absolute inset-0 rounded-full border backdrop-blur-2xl ${
                      isDark
                        ? active
                          ? "border-white/14 bg-[linear-gradient(180deg,rgba(255,255,255,0.14),rgba(255,255,255,0.07))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_24px_rgba(8,12,22,0.16)]"
                          : "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.12),rgba(255,255,255,0.05))] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_10px_24px_rgba(8,12,22,0.14)]"
                        : active
                          ? "border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(246,240,230,0.84))] shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_10px_24px_rgba(15,23,42,0.08)]"
                          : "border-[rgba(17,24,39,0.06)] bg-[linear-gradient(180deg,rgba(255,255,255,0.9),rgba(250,245,236,0.78))] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_10px_24px_rgba(15,23,42,0.06)]"
                    }`}
                    transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {!isAccountant ? (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className={`hidden items-center gap-3 rounded-full px-3 py-2 text-[13px] transition md:inline-flex ${
                isDark
                  ? "border border-white/10 bg-white/[0.04] text-[rgba(214,226,246,0.76)] hover:border-white/14 hover:text-[var(--text-strong)]"
                  : "border border-[rgba(17,24,39,0.08)] bg-white/78 text-[rgba(32,49,74,0.78)] hover:border-[rgba(17,24,39,0.14)] hover:text-[var(--text-strong)]"
              }`}
            >
              <span>Search or Jump</span>
              <span className="rounded-full border border-[var(--glass-border)] px-2 py-0.5 text-[10px] text-[var(--text-dim)]">Ctrl K</span>
            </button>
          ) : null}

          {!isAccountant ? <NotificationBell /> : null}

          <ThemeToggle theme={theme} onToggle={toggleTheme} />

          {user ? (
            <div
              className={`hidden h-10 min-w-10 items-center justify-center rounded-full px-3 text-xs font-semibold text-[var(--text-strong)] sm:inline-flex ${
                isDark
                  ? "border border-white/10 bg-white/[0.04]"
                  : "border border-[rgba(17,24,39,0.08)] bg-white/78 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
              }`}
            >
              {userInitials}
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleLogout}
            className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-[13px] font-medium transition hover:text-[var(--text-strong)] ${
              isDark
                ? "border border-white/10 bg-white/[0.04] text-[rgba(214,226,246,0.76)] hover:border-white/14"
                : "border border-[rgba(17,24,39,0.08)] bg-white/78 text-[rgba(32,49,74,0.78)] hover:border-[rgba(17,24,39,0.14)]"
            }`}
          >
            <span className="hidden sm:inline">Logout</span>
            <span className="sm:hidden">Out</span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setMenuOpen(false)}>
          <div
            className={`h-full w-72 p-4 backdrop-blur-2xl ${
              isDark
                ? "border-r border-white/10 bg-[rgba(10,14,24,0.92)]"
                : "border-r border-[rgba(17,24,39,0.08)] bg-[rgba(249,247,243,0.94)]"
            }`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-[var(--text-strong)]">Navigation</h3>
              <button
                className={`rounded-full px-3 py-1 text-sm text-[var(--text-soft)] ${
                  isDark ? "border border-white/10" : "border border-[rgba(17,24,39,0.08)] bg-white/70"
                }`}
                onClick={() => setMenuOpen(false)}
              >
                Close
              </button>
            </div>

            <nav className="space-y-2">
              {mobileNavItems.map((item) => {
                const active = pathname.startsWith(item);
                return (
                  <Link
                    key={item}
                    href={item}
                    onClick={() => setMenuOpen(false)}
                    className={`block rounded-xl px-3 py-2 text-sm transition ${
                      active
                        ? "border border-white/10 bg-white/[0.06] text-[var(--text-strong)]"
                        : "text-[var(--text-soft)] hover:bg-white/[0.05] hover:text-[var(--text-strong)]"
                    }`}
                  >
                    {item
                      .slice(1)
                      .replace(/-/g, " ")
                      .replace(/\b\w/g, (value) => value.toUpperCase())}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      ) : null}
    </header>
  );
}
