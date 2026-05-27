"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import GlassCard from "@/components/ui/GlassCard";
import { gsap, ScrollTrigger, registerGsapPlugins } from "@/lib/gsap";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

const STAGES = [
  { key: "INBOX", detail: "Email preview, sender, subject, timestamp, 3 RFQs today." },
  { key: "PARSED", detail: "Buyer, products, quantity, deadlines, and attachments extracted with confidence." },
  { key: "SOURCED", detail: "Top vendor matches, AI scores, capability fit, and response history." },
  { key: "QUOTED", detail: "Quotation summary, line items, value, and PDF ready to dispatch." },
  { key: "INVOICED", detail: "Invoice number, payment terms, due date, and converted commercial output." },
  { key: "CLOSED", detail: "Deal value, timeline, win confirmation, and full activity history." }
];

export default function WorkflowSection({ isDark }) {
  const wrapperRef = useRef(null);
  const pinRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (reduceMotion || !wrapperRef.current || !pinRef.current) {
      return undefined;
    }

    registerGsapPlugins();
    const trigger = ScrollTrigger.create({
      trigger: wrapperRef.current,
      pin: pinRef.current,
      start: "top top",
      end: "+=500%",
      pinSpacing: true,
      invalidateOnRefresh: true,
      anticipatePin: 1,
      scrub: 1,
      onUpdate: (self) => setProgress(self.progress)
    });

    return () => trigger.kill();
  }, [reduceMotion]);

  const activeIndex = useMemo(() => Math.min(STAGES.length - 1, Math.floor(progress * STAGES.length)), [progress]);
  const progressPercent = `${Math.max(0, Math.min(100, progress * 100))}%`;

  return (
    <section ref={wrapperRef} id="workflow" className="relative h-[520vh] bg-[var(--bg-deep)]">
      <div ref={pinRef} className="relative h-screen overflow-hidden bg-[var(--bg-deep)] py-10">
        <div className="mx-auto flex h-full max-w-7xl flex-col justify-center pb-16">
          <div className="mb-10 max-w-3xl">
            <p className="mono-label section-kicker">Workflow</p>
            <h2 className="mt-5 text-4xl font-light leading-tight tracking-[-0.04em] text-[var(--text-strong)] md:text-6xl">
              One pipeline.
              <br />
              Zero dropped balls.
            </h2>
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <GlassCard className={isDark ? "border-white/8 bg-white/[0.03]" : "border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.74)]"} padding="lg">
              <div className={`h-1 w-full overflow-hidden rounded-full ${isDark ? "bg-white/8" : "bg-[rgba(17,24,39,0.08)]"}`}>
                <div className="h-full rounded-full bg-gradient-to-r from-[var(--accent-teal)] to-[var(--accent-blue)] transition-[width] duration-200" style={{ width: progressPercent }} />
              </div>

              <div className="relative mt-16 hidden items-center justify-between md:flex">
                <div className={`absolute left-[7%] right-[7%] top-1/2 h-px -translate-y-1/2 ${isDark ? "bg-gradient-to-r from-white/12 via-[var(--accent-blue)]/20 to-white/12" : "bg-gradient-to-r from-[rgba(17,24,39,0.08)] via-[rgba(47,111,228,0.26)] to-[rgba(17,24,39,0.08)]"}`} />
                {STAGES.map((stage, index) => {
                  const threshold = index / (STAGES.length - 1);
                  const isActive = progress >= threshold;
                  return (
                    <div key={stage.key} className="relative z-10 flex flex-col items-center gap-4">
                      <div className={`h-5 w-5 rounded-full border transition-all duration-300 ${isActive ? "border-[var(--accent-teal)] bg-[var(--accent-teal)] shadow-[0_0_24px_rgba(0,201,167,0.32)]" : isDark ? "border-white/18 bg-[var(--bg-mid)]" : "border-[rgba(17,24,39,0.16)] bg-white"}`} />
                      <span className={`font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.22em] ${isActive ? "text-[var(--accent-teal)]" : "text-[var(--text-dim)]"}`}>
                        {stage.key}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-10 space-y-4 md:hidden">
                {STAGES.map((stage, index) => {
                  const isActive = index <= activeIndex;
                  return (
                    <div key={stage.key} className={`rounded-[16px] border px-4 py-3 ${isActive ? "border-[var(--accent-teal)]/30 bg-[rgba(0,201,167,0.08)]" : isDark ? "border-white/8 bg-white/[0.03]" : "border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.74)]"}`}>
                      <p className={`mono-label ${isActive ? "!text-[var(--accent-teal)]" : ""}`}>{stage.key}</p>
                    </div>
                  );
                })}
              </div>
            </GlassCard>

            <GlassCard className={isDark ? "border-white/8 bg-white/[0.04]" : "border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.82)]"} padding="lg">
              <p className="mono-label section-kicker">Active Stage</p>
              <h3 className="mt-4 text-3xl font-light text-[var(--text-strong)]">{STAGES[activeIndex].key}</h3>
              <p className="mt-4 text-lg leading-8 text-[var(--text-soft)]">{STAGES[activeIndex].detail}</p>

              <div className="mt-8 grid gap-3">
                {[
                  ["INBOX", "3 RFQs today"],
                  ["PARSED", "Confidence 97%"],
                  ["SOURCED", "Top vendor 94"],
                  ["QUOTED", "PDF ready"],
                  ["INVOICED", "Terms 30 days"],
                  ["CLOSED", "Win confirmed"]
                ].map(([label, value], index) => (
                  <div key={label} className={`rounded-[16px] border px-4 py-3 transition-all ${index === activeIndex ? "border-[var(--accent-teal)]/28 bg-[rgba(0,201,167,0.08)]" : isDark ? "border-white/8 bg-black/12" : "border-[rgba(17,24,39,0.08)] bg-[rgba(247,248,250,0.9)]"}`}>
                    <div className="flex items-center justify-between gap-4">
                      <span className="mono-label">{label}</span>
                      <span className="text-sm text-[var(--text-strong)]">{value}</span>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        </div>
      </div>
    </section>
  );
}
