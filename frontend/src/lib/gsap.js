"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let pluginsRegistered = false;

export function registerGsapPlugins() {
  if (pluginsRegistered || typeof window === "undefined") {
    return gsap;
  }

  gsap.registerPlugin(ScrollTrigger);
  pluginsRegistered = true;

  return gsap;
}

export { gsap, ScrollTrigger };
