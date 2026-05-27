"use client";

import { useEffect } from "react";
import { gsap, ScrollTrigger, registerGsapPlugins } from "@/lib/gsap";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export function useLenis(options = {}) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") {
      return undefined;
    }

    let lenis;
    let rafCallback;
    let isActive = true;

    async function setupLenis() {
      const lenisModule = await import("@studio-freight/lenis");
      const Lenis = lenisModule.default || lenisModule;

      if (!isActive) {
        return;
      }

      registerGsapPlugins();

      lenis = new Lenis({
        duration: 1.2,
        smoothWheel: true,
        touchMultiplier: 1,
        easing: (time) => Math.min(1, 1.001 - Math.pow(2, -10 * time)),
        ...options
      });

      lenis.on("scroll", () => {
        ScrollTrigger.update();
      });

      rafCallback = (time) => {
        lenis?.raf(time * 1000);
      };

      gsap.ticker.add(rafCallback);
      gsap.ticker.lagSmoothing(0);
    }

    setupLenis();

    return () => {
      isActive = false;

      if (rafCallback) {
        gsap.ticker.remove(rafCallback);
      }

      if (lenis) {
        lenis.destroy();
      }
    };
  }, [options, reducedMotion]);
}
