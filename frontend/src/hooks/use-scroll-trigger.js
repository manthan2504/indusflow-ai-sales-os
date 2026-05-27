"use client";

import { useEffect } from "react";
import { registerGsapPlugins, ScrollTrigger } from "@/lib/gsap";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export function useScrollTrigger(setup, dependencies = []) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined" || typeof setup !== "function") {
      return undefined;
    }

    registerGsapPlugins();

    const cleanup = setup();

    return () => {
      if (typeof cleanup === "function") {
        cleanup();
      }
      ScrollTrigger.refresh();
    };
  }, [reducedMotion, setup, ...dependencies]);
}
