import { AuthGuard } from "@/components/auth/auth-guard";
import { ErrorBoundary } from "@/components/errors/error-boundary";
import { Navbar } from "@/components/layout/navbar";
import { RouteSkeletonGate } from "@/components/layout/route-skeleton-gate";
import { Sidebar } from "@/components/layout/sidebar";
import { NotificationsProvider } from "@/contexts/notifications-context";

export default function DashboardLayout({
  children
}) {
  return (
    <AuthGuard>
      <NotificationsProvider>
        <div className="landing-shell relative min-h-screen overflow-x-hidden text-[var(--text-primary)] lg:flex">
          <div className="dot-grid pointer-events-none fixed inset-0 opacity-20" />
          <div className="mesh-bg pointer-events-none fixed inset-0 opacity-90" />
          <ErrorBoundary>
            <Sidebar />
          </ErrorBoundary>
          <div className="relative z-10 flex-1">
            <Navbar />
            <ErrorBoundary>
              <main className="p-4 sm:p-6 lg:p-8">
                <RouteSkeletonGate minDurationMs={650}>{children}</RouteSkeletonGate>
              </main>
            </ErrorBoundary>
          </div>
        </div>
      </NotificationsProvider>
    </AuthGuard>
  );
}
