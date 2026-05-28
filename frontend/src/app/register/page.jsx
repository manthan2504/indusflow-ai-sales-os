"use client";

import { useAuth } from "@/contexts/auth-context";
import { AuthPageLoading } from "@/components/auth/auth-page-loading";
import { ApiError } from "@/lib/api";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export default function RegisterPage() {
  const { user, loading, register } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [theme, setTheme] = useState("dark");
  const [hoveredKey, setHoveredKey] = useState(null);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  useEffect(() => {
    if (!loading && user) {
      router.replace(user.role === "accountant" ? "/invoices" : "/landing");
    }
  }, [loading, user, router]);

  const handleSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      setError(null);

      if (password !== confirmPassword) {
        setError("Passwords do not match");
        return;
      }

      setSubmitting(true);
      try {
        await register(fullName, email, password);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Unable to create account");
      } finally {
        setSubmitting(false);
      }
    },
    [confirmPassword, email, fullName, password, register]
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    document.documentElement.classList.toggle("light", nextTheme !== "dark");
  }, [theme]);

  const isDark = theme === "dark";
  const pageClassName = isDark
    ? "landing-shell relative min-h-screen overflow-hidden px-4 py-6 md:px-6"
    : "relative min-h-screen overflow-hidden bg-[linear-gradient(180deg,#fbfcfe_0%,#f6f8fb_52%,#f4efe7_100%)] px-4 py-6 text-[#0e1726] md:px-6";
  const headerShellClassName = isDark
    ? "glass glass-elevated flex w-full max-w-max items-center gap-3 rounded-full px-3 py-2 md:px-4"
    : "flex w-full max-w-max items-center gap-3 rounded-full border border-[rgba(17,24,39,0.09)] bg-[linear-gradient(180deg,rgba(255,255,255,0.88),rgba(248,242,233,0.82))] px-3 py-2 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl md:px-4";
  const headerNavTextClassName = isDark
    ? "text-sm font-medium tracking-[0.02em] text-[var(--text-strong)]"
    : "text-sm font-medium tracking-[0.02em] text-[#0e1726]";
  const kickerClassName = isDark ? "mono-label section-kicker" : "mono-label section-kicker !text-[#d9911a]";
  const titleClassName = isDark
    ? "mt-6 text-[3.1rem] font-light leading-[0.94] tracking-[-0.055em] text-[var(--text-strong)] md:text-[5.2rem]"
    : "mt-6 text-[3.1rem] font-light leading-[0.94] tracking-[-0.055em] text-[#0b1220] md:text-[5.2rem]";
  const bodyTextClassName = isDark
    ? "mx-auto mt-6 max-w-2xl text-lg leading-8 text-[var(--text-soft)] md:text-xl lg:mx-0 lg:max-w-xl"
    : "mx-auto mt-6 max-w-2xl text-lg leading-8 text-[rgba(16,24,40,0.74)] md:text-xl lg:mx-0 lg:max-w-xl";
  const supportLineClassName = isDark
    ? "mx-auto mt-7 max-w-2xl font-[family-name:var(--font-mono)] text-[11px] font-medium uppercase tracking-[0.18em] text-[rgba(192,208,232,0.72)] lg:mx-0"
    : "mx-auto mt-7 max-w-2xl font-[family-name:var(--font-mono)] text-[11px] font-medium uppercase tracking-[0.18em] text-[rgba(55,65,81,0.64)] lg:mx-0";
  const statValueClassName = isDark
    ? "text-2xl font-light text-[var(--text-strong)] md:text-3xl"
    : "text-2xl font-light text-[#0b1220] md:text-3xl";
  const statLabelClassName = isDark
    ? "mt-1 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.22em] text-[var(--text-dim)]"
    : "mt-1 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.22em] text-[rgba(55,65,81,0.56)]";
  const formShellClassName = isDark
    ? "glass glass-elevated mx-auto max-w-[560px] rounded-[28px] border-white/12 bg-[rgba(10,14,24,0.76)] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.32)] md:p-8"
    : "mx-auto max-w-[560px] rounded-[28px] border border-[rgba(17,24,39,0.10)] bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(248,242,233,0.88))] p-6 shadow-[0_24px_80px_rgba(15,23,42,0.10)] backdrop-blur-2xl md:p-8";
  const formTitleClassName = isDark
    ? "mt-4 text-[2rem] font-light tracking-[-0.04em] text-[var(--text-strong)]"
    : "mt-4 text-[2rem] font-light tracking-[-0.04em] text-[#0b1220]";
  const formBodyClassName = isDark
    ? "mt-4 text-sm leading-7 text-[var(--text-soft)]"
    : "mt-4 text-sm leading-7 text-[rgba(17,24,39,0.72)]";
  const labelClassName = isDark
    ? "mono-label !text-[rgba(214,226,246,0.74)]"
    : "mono-label !text-[rgba(31,41,55,0.64)]";
  const textInputClassName = isDark
    ? "mt-2 w-full rounded-[16px] border border-white/10 bg-white/[0.04] px-4 py-3.5 text-sm text-[var(--text-strong)] outline-none transition placeholder:text-[rgba(176,194,222,0.42)] focus:border-[rgba(0,201,167,0.32)] focus:bg-white/[0.06] focus:shadow-[0_0_0_3px_rgba(0,201,167,0.08)]"
    : "mt-2 w-full rounded-[16px] border border-[rgba(17,24,39,0.10)] bg-[rgba(255,255,255,0.78)] px-4 py-3.5 text-sm text-[#0b1220] outline-none transition placeholder:text-[rgba(55,65,81,0.42)] focus:border-[rgba(15,174,150,0.34)] focus:bg-white focus:shadow-[0_0_0_3px_rgba(15,174,150,0.08)]";
  const passwordInputClassName = isDark
    ? "mt-2 w-full rounded-[16px] border border-white/10 bg-white/[0.04] px-4 py-3.5 text-sm text-[var(--text-strong)] outline-none transition placeholder:text-[rgba(176,194,222,0.42)] focus:border-[rgba(61,142,245,0.32)] focus:bg-white/[0.06] focus:shadow-[0_0_0_3px_rgba(61,142,245,0.08)]"
    : "mt-2 w-full rounded-[16px] border border-[rgba(17,24,39,0.10)] bg-[rgba(255,255,255,0.78)] px-4 py-3.5 text-sm text-[#0b1220] outline-none transition placeholder:text-[rgba(55,65,81,0.42)] focus:border-[rgba(47,111,228,0.30)] focus:bg-white focus:shadow-[0_0_0_3px_rgba(47,111,228,0.08)]";
  const submitButtonClassName = isDark
    ? "group inline-flex w-full items-center justify-center gap-3 rounded-full border border-[rgba(0,201,167,0.32)] bg-[rgba(0,201,167,0.14)] px-6 py-4 text-sm font-medium text-[var(--accent-teal)] transition hover:border-[rgba(0,201,167,0.46)] hover:bg-[rgba(0,201,167,0.18)] hover:shadow-[0_0_32px_rgba(0,201,167,0.22)] disabled:cursor-not-allowed disabled:opacity-60"
    : "group inline-flex w-full items-center justify-center gap-3 rounded-full border border-[rgba(15,174,150,0.20)] bg-[rgba(15,174,150,0.10)] px-6 py-4 text-sm font-medium text-[#0fae96] transition hover:border-[rgba(15,174,150,0.34)] hover:bg-[rgba(15,174,150,0.14)] hover:shadow-[0_14px_38px_rgba(15,174,150,0.16)] disabled:cursor-not-allowed disabled:opacity-60";
  const submitIconClassName = isDark
    ? "inline-flex h-8 w-8 items-center justify-center rounded-full border border-[rgba(0,201,167,0.22)] bg-[rgba(255,255,255,0.06)] transition duration-300 group-hover:translate-x-0.5 group-hover:border-[rgba(0,201,167,0.42)] group-hover:bg-[rgba(255,255,255,0.1)]"
    : "inline-flex h-8 w-8 items-center justify-center rounded-full border border-[rgba(15,174,150,0.16)] bg-white/80 transition duration-300 group-hover:translate-x-0.5 group-hover:border-[rgba(15,174,150,0.30)] group-hover:bg-white";
  const footerRowClassName = isDark
    ? "mt-6 flex flex-col gap-3 text-sm text-[var(--text-soft)] sm:flex-row sm:items-center sm:justify-between"
    : "mt-6 flex flex-col gap-3 text-sm text-[rgba(17,24,39,0.72)] sm:flex-row sm:items-center sm:justify-between";
  const backLinkClassName = isDark
    ? "font-medium text-[var(--text-strong)] transition hover:text-[var(--accent-teal)]"
    : "font-medium text-[#0e1726] transition hover:text-[#0fae96]";
  const gradientTextClassName = isDark
    ? "text-gradient-encon"
    : "bg-[linear-gradient(135deg,#0b1220_0%,#2f6fe4_52%,#0fae96_100%)] bg-clip-text text-transparent";

  if (loading) {
    return <AuthPageLoading mode="register" />;
  }

  if (user) return null;

  return (
    <main className={pageClassName}>
      <div className={`dot-grid pointer-events-none fixed inset-0 ${isDark ? "opacity-20" : "opacity-[0.28]"}`} />
      <div className={`mesh-bg pointer-events-none fixed inset-0 ${isDark ? "opacity-90" : "opacity-70"}`} />

      <div
        className={`pointer-events-none absolute left-[8%] top-[12%] h-[300px] w-[300px] rounded-full blur-[90px] ${
          isDark ? "bg-[rgba(0,201,167,0.08)]" : "bg-[rgba(15,174,150,0.10)]"
        }`}
      />
      <div
        className={`pointer-events-none absolute right-[10%] top-[20%] h-[380px] w-[380px] rounded-full blur-[110px] ${
          isDark ? "bg-[rgba(61,142,245,0.1)]" : "bg-[rgba(47,111,228,0.12)]"
        }`}
      />
      <div
        className={`pointer-events-none absolute bottom-[-80px] left-1/2 h-[420px] w-[920px] -translate-x-1/2 rounded-full blur-[80px] ${
          isDark
            ? "bg-[radial-gradient(circle,rgba(61,142,245,0.08),transparent_68%)]"
            : "bg-[radial-gradient(circle,rgba(47,111,228,0.10),transparent_70%)]"
        }`}
      />
      {!isDark ? (
        <div className="pointer-events-none absolute inset-x-0 top-[14%] mx-auto h-[520px] w-[min(92vw,1180px)] rounded-[48px] border border-[rgba(17,24,39,0.05)] bg-[linear-gradient(180deg,rgba(255,255,255,0.18),rgba(248,242,233,0.30))] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]" />
      ) : null}

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] max-w-7xl flex-col">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="flex justify-center"
        >
          <div className={headerShellClassName}>
            <div className="flex items-center gap-3 rounded-full px-2 py-1.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_88%,white_12%)] text-xs font-semibold text-[var(--text-strong)]">E</span>
              <span className={headerNavTextClassName}>IndusFlow AI</span>
            </div>

            <div className="hidden items-center gap-1 md:flex" onMouseLeave={() => setHoveredKey(null)}>
              <Link
                href="/login"
                onMouseEnter={() => setHoveredKey("signin")}
                className={`relative rounded-full px-3 py-2 text-[13px] transition ${
                  isDark ? "text-[rgba(200,215,240,0.58)] hover:text-[var(--text-strong)]" : "text-[rgba(31,41,55,0.72)] hover:text-[#0e1726]"
                }`}
              >
                {hoveredKey === "signin" ? (
                  <motion.span
                    layoutId="register-navbar-glass-hover"
                    className={`absolute inset-0 rounded-full border backdrop-blur-2xl ${
                      isDark
                        ? "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.13),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_28px_rgba(8,12,22,0.16)]"
                        : "border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(248,242,233,0.82))] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_10px_26px_rgba(15,23,42,0.08)]"
                    }`}
                    transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
                  />
                ) : null}
                <span className="relative z-10">Secure sign in</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              onMouseEnter={() => setHoveredKey("theme")}
              onMouseLeave={() => setHoveredKey((current) => (current === "theme" ? null : current))}
              className={`relative inline-flex h-11 w-[90px] items-center rounded-full px-1.5 transition ${
                isDark
                  ? "border border-white/10 bg-white/[0.04]"
                  : "border border-[rgba(17,24,39,0.10)] bg-[rgba(255,255,255,0.82)]"
              }`}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {hoveredKey === "theme" ? (
                <motion.span
                  layoutId="register-navbar-glass-hover"
                  className={`absolute inset-0 rounded-full border backdrop-blur-2xl ${
                    isDark
                      ? "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.13),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_28px_rgba(8,12,22,0.16)]"
                      : "border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(248,242,233,0.82))] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_10px_26px_rgba(15,23,42,0.08)]"
                  }`}
                  transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
                />
              ) : null}
              <span className="relative z-10 flex w-full items-center justify-between px-1">
                <span className={`transition ${isDark ? "text-[rgba(255,214,102,0.95)]" : "text-[rgba(255,183,77,0.78)]"}`}>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3.5" />
                    <path d="M12 2.75v2.5M12 18.75v2.5M21.25 12h-2.5M5.25 12h-2.5M18.54 5.46l-1.77 1.77M7.23 16.77l-1.77 1.77M18.54 18.54l-1.77-1.77M7.23 7.23 5.46 5.46" />
                  </svg>
                </span>
                <span className={`transition ${isDark ? "text-[rgba(214,226,246,0.7)]" : "text-[rgba(31,41,55,0.72)]"}`}>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                    <path d="M14.78 3.3a.75.75 0 0 0-.96.9 8.33 8.33 0 0 1-10.27 10.27.75.75 0 0 0-.9.96A9.74 9.74 0 1 0 14.78 3.3Z" />
                  </svg>
                </span>
              </span>
              <motion.span
                animate={{ x: isDark ? 0 : 42 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className={`absolute left-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full ${
                  isDark
                    ? "bg-[linear-gradient(180deg,rgba(255,255,255,0.16),rgba(255,255,255,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_8px_18px_rgba(8,12,22,0.28)]"
                    : "bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(245,238,229,0.92))] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_18px_rgba(15,23,42,0.12)]"
                }`}
              >
                {isDark ? (
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-[rgba(255,214,102,0.95)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3.5" />
                    <path d="M12 2.75v2.5M12 18.75v2.5M21.25 12h-2.5M5.25 12h-2.5M18.54 5.46l-1.77 1.77M7.23 16.77l-1.77 1.77M18.54 18.54l-1.77-1.77M7.23 7.23 5.46 5.46" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-[rgba(31,41,55,0.82)]" fill="currentColor" aria-hidden="true">
                    <path d="M14.78 3.3a.75.75 0 0 0-.96.9 8.33 8.33 0 0 1-10.27 10.27.75.75 0 0 0-.9.96A9.74 9.74 0 1 0 14.78 3.3Z" />
                  </svg>
                )}
              </motion.span>
            </button>
          </div>
        </motion.header>

        <div className="flex flex-1 items-center py-10 md:py-14">
          <div className="grid w-full items-center gap-12 lg:grid-cols-[0.88fr_1.12fr]">
            <div className="relative z-10 text-center lg:text-left">
              <motion.p
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className={kickerClassName}
              >
                Access Layer
              </motion.p>

              <motion.h1
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.85, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={titleClassName}
              >
                Create your
                <br />
                workspace for
                <br />
                <span className={gradientTextClassName}>industrial sales.</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.75, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={bodyTextClassName}
              >
                Register your approved work account to centralize RFQs, vendor intelligence, quotation workflows, and the command layer your team runs on.
              </motion.p>

              <motion.p
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className={supportLineClassName}
              >
                APPROVED B2B USERS ONLY · ACCOUNT ACCESS · AI WORKFLOW CONTROL · OPERATIONAL CLARITY
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
                className="mt-12 grid max-w-md grid-cols-3 gap-5 mx-auto lg:mx-0 lg:max-w-none"
              >
                {[
                  ["24h", "Approval Window"],
                  ["Multi", "Team Access"],
                  ["Secure", "Workspace Setup"]
                ].map(([value, label]) => (
                  <div
                    key={label}
                    className={`rounded-[18px] px-3 py-3 text-center lg:text-left ${
                      isDark
                        ? ""
                        : "border border-[rgba(17,24,39,0.06)] bg-[rgba(255,255,255,0.52)] shadow-[0_10px_30px_rgba(15,23,42,0.05)] backdrop-blur-xl"
                    }`}
                  >
                    <p className={statValueClassName}>{value}</p>
                    <p className={statLabelClassName}>{label}</p>
                  </div>
                ))}
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className={formShellClassName}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className={kickerClassName}>Workspace Registration</p>
                    <h2 className={formTitleClassName}>Create account</h2>
                  </div>
                  <span className="pill pill-blue">Access Request</span>
                </div>

                <p className={formBodyClassName}>
                  Use an approved work email to create your industrial sales workspace account.
                </p>

                <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                  <div>
                    <label htmlFor="fullName" className={labelClassName}>
                      Full Name
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      className={textInputClassName}
                      placeholder="Jordan Lee"
                    />
                  </div>

                  <div>
                    <label htmlFor="email" className={labelClassName}>
                      Work Email
                    </label>
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={textInputClassName}
                      placeholder="procurement@novacomponents.example.com"
                    />
                  </div>

                  <div>
                    <label htmlFor="password" className={labelClassName}>
                      Password
                    </label>
                    <input
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={passwordInputClassName}
                      placeholder="Create a secure password"
                    />
                    <p className={`mt-2 text-xs ${isDark ? "text-[rgba(176,194,222,0.54)]" : "text-[rgba(55,65,81,0.52)]"}`}>
                      Minimum 8 characters.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className={labelClassName}>
                      Confirm Password
                    </label>
                    <input
                      id="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className={passwordInputClassName}
                      placeholder="Repeat your password"
                    />
                  </div>

                  {error ? (
                    <p className="rounded-[16px] border border-[rgba(248,187,74,0.24)] bg-[rgba(248,187,74,0.08)] px-4 py-3 text-sm text-[var(--accent-amber)]">
                      {error}
                    </p>
                  ) : null}

                  <button type="submit" disabled={submitting} className={submitButtonClassName}>
                    <span>{submitting ? "Creating account..." : "Create Workspace"}</span>
                    <span className={submitIconClassName}>
                      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 14L14 6" />
                        <path d="M7.75 6H14v6.25" />
                      </svg>
                    </span>
                  </button>
                </form>

                <div className={footerRowClassName}>
                  <p>
                    Already have an account?{" "}
                    <Link href="/login" className="font-medium text-[var(--accent-blue)] underline-offset-4 hover:underline">
                      Sign in
                    </Link>
                  </p>
                  <Link href="/landing" className={backLinkClassName}>
                    Back to site
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </main>
  );
}
