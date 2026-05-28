"use client";

import Link from "next/link";

export default function CTASection({ isDark }) {
  return (
    <section id="pricing" className="relative py-28 text-center md:py-36">
      <div className="absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent-teal)]/10 blur-[120px]" />

      <div className="relative mx-auto max-w-4xl">
        <h2 className="text-4xl font-light leading-tight tracking-[-0.04em] text-[var(--text-strong)] md:text-7xl">
          Your sales operation
          <br />
          is ready for an upgrade.
        </h2>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[var(--text-soft)]">
          Start with IndusFlow AI Sales OS, built for the complexity of industrial B2B, not around it.
        </p>

        <Link
          href="#"
          className="group mt-10 inline-flex items-center gap-4 text-base font-medium text-[var(--text-strong)] transition hover:text-[var(--accent-teal)]"
        >
          <span>Request Early Access</span>
          <span
            aria-hidden="true"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition duration-300 group-hover:translate-x-0.5 group-hover:border-[rgba(0,201,167,0.3)] ${
              isDark
                ? "border border-white/10 bg-white/[0.04] group-hover:bg-[rgba(255,255,255,0.08)]"
                : "border border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.84)] group-hover:bg-[rgba(236,251,247,0.92)]"
            }`}
          >
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 14L14 6" />
              <path d="M7.75 6H14v6.25" />
            </svg>
          </span>
        </Link>

        <p className="section-kicker mt-6 font-[family-name:var(--font-mono)] text-[12px] uppercase tracking-[0.16em]">
          No generic CRM. No spreadsheet workarounds. Just an operating system.
        </p>
      </div>
    </section>
  );
}
