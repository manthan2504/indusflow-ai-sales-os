"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CardGridSkeleton, TableSkeleton } from "@/components/ui/skeleton";

function DashboardRouteSkeleton() {
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="skeleton-shimmer h-3 w-24 rounded-full opacity-80" />
        <div className="skeleton-shimmer h-10 w-64 rounded-[14px]" />
      </div>
      <CardGridSkeleton />
      <TableSkeleton columns={6} rows={6} />
    </div>
  );
}

export function RouteSkeletonGate({ children, minDurationMs = 2200 }) {
  const pathname = usePathname();
  const [showSkeleton, setShowSkeleton] = useState(true);

  useEffect(() => {
    let active = true;
    setShowSkeleton(true);
    const timer = window.setTimeout(() => {
      if (active) setShowSkeleton(false);
    }, minDurationMs);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [pathname, minDurationMs]);

  return (
    <div className="relative">
      <div className={showSkeleton ? "pointer-events-none select-none opacity-0" : "opacity-100"}>{children}</div>
      {showSkeleton ? (
        <div className="pointer-events-none absolute inset-0">
          <DashboardRouteSkeleton />
        </div>
      ) : null}
    </div>
  );
}
