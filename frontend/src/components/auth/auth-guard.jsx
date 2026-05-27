"use client";

import { useAuth } from "@/contexts/auth-context";
import { getStoredToken } from "@/lib/auth-storage";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

export function AuthGuard({ children }) {
  const { user, loading, token, refreshUser, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const activeToken = token ?? getStoredToken();

  useEffect(() => {
    if (loading || user) {
      return;
    }
    if (!activeToken) {
      router.replace("/login");
      return;
    }
    void refreshUser().catch(() => {
      logout();
      router.replace("/login");
    });
  }, [loading, user, activeToken, refreshUser, logout, router]);

  useEffect(() => {
    if (loading || !user) return;
    if (user.role !== "accountant") return;
    const allowed =
      pathname?.startsWith("/invoices") ||
      pathname?.startsWith("/payments-received") ||
      pathname?.startsWith("/purchase-orders") ||
      pathname?.startsWith("/quotations/");
    if (!allowed) {
      router.replace("/invoices");
    }
  }, [loading, pathname, router, user]);

  if (loading) {
    return (
      <div className="landing-shell relative min-h-screen overflow-hidden text-[var(--text-primary)]">
        <div className="dot-grid pointer-events-none fixed inset-0 opacity-20" />
        <div className="mesh-bg pointer-events-none fixed inset-0 opacity-90" />
        <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
          <div className="panel w-full max-w-xl overflow-hidden p-8 text-center">
            <p className="page-kicker">ENCON AI Sales Copilot</p>
            <h1 className="mt-3 text-[2rem] font-light tracking-[-0.05em] text-[var(--text-strong)]">
              Restoring your
              <br />
              sales command center.
            </h1>
            <p className="mt-4 text-sm leading-7 text-[var(--text-soft)]">
              Syncing your workspace, reminders, and pipeline context so the dashboard opens ready for action.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <div className="rounded-[20px] border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] p-4 text-left">
                <div className="skeleton-shimmer h-2.5 w-16 rounded-full opacity-80" />
                <div className="skeleton-shimmer mt-4 h-8 w-20 rounded-[12px]" />
              </div>
              <div className="rounded-[20px] border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] p-4 text-left">
                <div className="skeleton-shimmer h-2.5 w-20 rounded-full opacity-80" />
                <div className="skeleton-shimmer mt-4 h-8 w-24 rounded-[12px]" />
              </div>
              <div className="rounded-[20px] border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] p-4 text-left">
                <div className="skeleton-shimmer h-2.5 w-14 rounded-full opacity-80" />
                <div className="skeleton-shimmer mt-4 h-8 w-16 rounded-[12px]" />
              </div>
            </div>

            <div className="mt-6 overflow-hidden rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_84%,transparent)] p-1">
              <div className="skeleton-shimmer h-2.5 w-1/2 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user && !activeToken) {
    return null;
  }

  if (user?.role === "accountant") {
    const allowed =
      pathname?.startsWith("/invoices") ||
      pathname?.startsWith("/payments-received") ||
      pathname?.startsWith("/purchase-orders") ||
      pathname?.startsWith("/quotations/");
    if (!allowed) {
      return null;
    }
  }

  return <>{children}</>;
}
