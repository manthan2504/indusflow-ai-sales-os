"use client";

import { useAuth } from "@/contexts/auth-context";
import { useRouter } from "next/navigation";

export function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-slate-950/80 px-6 py-4 backdrop-blur">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Portfolio SaaS</p>
          <h2 className="text-sm font-medium text-slate-200">ENCON AI Sales Copilot</h2>
        </div>
        <div className="flex items-center gap-3">
          {user ? (
            <span className="hidden text-sm text-slate-400 sm:inline">{user.email}</span>
          ) : null}
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-border bg-slate-900/80 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
