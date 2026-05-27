"use client";

import { useEffect, useRef } from "react";

export function useRefreshOnReturn(refresh, options = {}) {
  const { enabled = true, throttleMs = 3000 } = options;
  const lastRunRef = useRef(0);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof document === "undefined") {
      return undefined;
    }

    const runRefresh = () => {
      const now = Date.now();
      if (inFlightRef.current || now - lastRunRef.current < throttleMs) return;
      lastRunRef.current = now;
      inFlightRef.current = true;
      void Promise.resolve(refresh())
        .catch(() => {})
        .finally(() => {
          inFlightRef.current = false;
        });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        runRefresh();
      }
    };

    window.addEventListener("focus", runRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", runRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, refresh, throttleMs]);
}
