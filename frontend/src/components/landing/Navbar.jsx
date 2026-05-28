"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useCallback, useState } from "react";
import { useAuth } from "@/contexts/auth-context";

const NAV_LINKS = [
  { label: "Platform", href: "#platform" },
  { label: "Workflow", href: "#workflow" },
  { label: "Pricing", href: "#pricing" }
];

function LandingThemeToggle({ theme, onToggle }) {
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`relative inline-flex h-11 w-[92px] items-center rounded-full px-1.5 backdrop-blur-2xl transition ${
        isDark
          ? "border border-white/10 bg-white/[0.04] hover:border-white/14"
          : "border border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.82)] shadow-[inset_0_1px_0_rgba(255,255,255,0.82)] hover:border-[rgba(17,24,39,0.12)]"
      }`}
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

export default function Navbar({ theme, isDark, onToggleTheme }) {
  const { user, logout } = useAuth();
  const ctaHref = user ? "/dashboard" : "/login";
  const ctaLabel = user ? "Dashboard" : "Log in";
  const [hoveredKey, setHoveredKey] = useState(null);
  const handleNavClick = useCallback((event, href) => {
    if (!href.startsWith("#")) return;

    event.preventDefault();

    const target = document.querySelector(href);
    if (!target) return;

    target.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }, []);

  const handleLogout = useCallback(() => {
    logout();
  }, [logout]);

  return (
    <motion.header
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 1.2, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-5 z-50 flex justify-center px-4"
    >
      <div
        className={`flex w-full max-w-max items-center gap-3 rounded-full px-3 py-2 md:px-4 ${
          isDark
            ? "glass glass-elevated"
            : "border border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(247,241,232,0.84))] shadow-[0_18px_48px_rgba(15,23,42,0.08)] backdrop-blur-2xl"
        }`}
      >
        <div className="flex items-center gap-3 rounded-full px-2 py-1.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_88%,white_12%)] text-xs font-semibold text-[var(--text-strong)]">E</span>
        <span className="text-sm font-medium tracking-[0.02em] text-[var(--text-strong)]">IndusFlow AI</span>
        </div>

        <nav className="hidden items-center gap-1 md:flex" onMouseLeave={() => setHoveredKey(null)}>
          {NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={(event) => handleNavClick(event, item.href)}
              onMouseEnter={() => setHoveredKey(item.label)}
              className={`relative rounded-full px-3 py-2 text-[13px] transition hover:text-[var(--text-strong)] ${
                isDark ? "text-[rgba(200,215,240,0.58)]" : "text-[rgba(31,41,55,0.72)]"
              }`}
            >
              {hoveredKey === item.label ? (
                <motion.span
                  layoutId="navbar-glass-hover"
                  className={`absolute inset-0 rounded-full border backdrop-blur-2xl ${
                    isDark
                      ? "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.13),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_28px_rgba(8,12,22,0.16)]"
                      : "border-[rgba(17,24,39,0.06)] bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(246,240,230,0.84))] shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_12px_28px_rgba(15,23,42,0.08)]"
                  }`}
                  transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
            </Link>
          ))}
        </nav>

        <Link
          href={ctaHref}
          onMouseEnter={() => setHoveredKey("cta")}
          onMouseLeave={() => setHoveredKey((current) => (current === "cta" ? null : current))}
          className="relative inline-flex items-center gap-2 rounded-full border border-[rgba(0,201,167,0.3)] bg-[rgba(0,201,167,0.12)] px-4 py-2 text-[13px] font-medium text-[var(--accent-teal)] transition hover:border-[rgba(0,201,167,0.45)] hover:bg-[rgba(0,201,167,0.16)]"
        >
          {hoveredKey === "cta" ? (
            <motion.span
              layoutId="navbar-glass-hover"
              className={`absolute inset-0 rounded-full border backdrop-blur-2xl ${
                isDark
                  ? "border-[rgba(255,255,255,0.16)] bg-[linear-gradient(180deg,rgba(255,255,255,0.14),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_28px_rgba(0,201,167,0.12)]"
                  : "border-[rgba(15,174,150,0.26)] bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(236,251,247,0.88))] shadow-[0_12px_28px_rgba(15,174,150,0.12)]"
              }`}
              transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
            />
          ) : null}
          <span className="relative z-10">{ctaLabel}</span>
          <span
            aria-hidden="true"
            className="relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[rgba(0,201,167,0.22)] bg-[rgba(255,255,255,0.06)]"
          >
            <svg viewBox="0 0 20 20" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 14L14 6" />
              <path d="M7.75 6H14v6.25" />
            </svg>
          </span>
        </Link>

        <LandingThemeToggle theme={theme} onToggle={onToggleTheme} />

        {user ? (
          <button
            type="button"
            onClick={handleLogout}
            onMouseEnter={() => setHoveredKey("logout")}
            onMouseLeave={() => setHoveredKey((current) => (current === "logout" ? null : current))}
            className={`relative inline-flex items-center gap-2 rounded-full px-3 py-2 text-[13px] font-medium transition hover:text-[var(--text-strong)] ${
              isDark ? "text-[rgba(214,226,246,0.76)]" : "text-[rgba(31,41,55,0.76)]"
            }`}
          >
            {hoveredKey === "logout" ? (
              <motion.span
                layoutId="navbar-glass-hover"
                className={`absolute inset-0 rounded-full border backdrop-blur-2xl ${
                  isDark
                    ? "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.13),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_28px_rgba(8,12,22,0.16)]"
                    : "border-[rgba(17,24,39,0.06)] bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(246,240,230,0.84))] shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_12px_28px_rgba(15,23,42,0.08)]"
                }`}
                transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
              />
            ) : null}
            <span className="relative z-10">Logout</span>
          </button>
        ) : null}
      </div>
    </motion.header>
  );
}
