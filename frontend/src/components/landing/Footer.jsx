"use client";

import Link from "next/link";

export default function Footer({ isDark }) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className={`py-10 ${isDark ? "border-t border-white/7" : "border-t border-[rgba(17,24,39,0.08)]"}`}>
      <div className="grid gap-8 text-sm text-[var(--text-soft)] md:grid-cols-3">
        <div>
          <p className="text-[var(--text-strong)]">IndusFlow AI</p>
          <p className="mt-2">AI-powered industrial sales and sourcing operating system.</p>
          <p className="mt-2">© {currentYear}</p>
        </div>
        <div>
          <p className="text-[var(--text-strong)]">Links</p>
          <div className="mt-2 space-y-2">
            <Link href="#platform" className="block hover:text-[var(--text-strong)]">Platform</Link>
            <Link href="#workflow" className="block hover:text-[var(--text-strong)]">Workflow</Link>
            <Link href="#pricing" className="block hover:text-[var(--text-strong)]">Pricing</Link>
          </div>
        </div>
        <div>
          <p className="text-[var(--text-strong)]">Legal</p>
          <div className="mt-2 space-y-2">
            <span className="block">Privacy</span>
            <span className="block">Terms</span>
            <span className="block">Contact</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
