"use client";

import { useEffect, useRef } from "react";
import GlassCard from "@/components/ui/GlassCard";
import { gsap, ScrollTrigger, registerGsapPlugins } from "@/lib/gsap";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

const OUTPUT_FIELDS = [
  ["BUYER", "Nova Components India"],
  ["CONTACT", "procurement@novacomponents.example.com"],
  ["PRODUCTS", "SS Pipe 6mm · MS Angle · ERW Tube · GI Pipe"],
  ["QUANTITY", "200 / 150 / 300 / 80"],
  ["DEADLINE", "This Friday"],
  ["ATTACHMENTS", "spec_sheet.pdf [3]"]
];

export default function AIDetectionSection({ isDark }) {
  const sectionRef = useRef(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion || !sectionRef.current) {
      return undefined;
    }

    registerGsapPlugins();
    const ctx = gsap.context(() => {
      const outputRows = gsap.utils.toArray(".ai-output-row");
      const highlights = gsap.utils.toArray(".ai-highlight");

      gsap.set(outputRows, { opacity: 0, y: 18 });
      gsap.set(".scan-line", { yPercent: -110 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 75%",
          end: "bottom 40%",
          scrub: 1
        }
      });

      tl.to(".scan-line", { yPercent: 110, ease: "none" }, 0)
        .to(
          highlights,
          {
            backgroundColor: "rgba(0, 201, 167, 0.16)",
            borderColor: "rgba(0, 201, 167, 0.3)",
            color: "rgba(240,244,255,0.96)",
            stagger: 0.18
          },
          0.1
        )
        .to(
          outputRows,
          {
            opacity: 1,
            y: 0,
            stagger: 0.12,
            ease: "power3.out"
          },
          0.22
        )
        .to(".ai-output-shell", { boxShadow: "0 0 0 1px rgba(0,201,167,0.18), 0 0 48px rgba(0,201,167,0.12)" }, 0.58);
    }, sectionRef);

    return () => {
      ctx.revert();
      ScrollTrigger.refresh();
    };
  }, [reduceMotion]);

  return (
    <section ref={sectionRef} id="platform" className="py-24 md:py-32">
      <div className="mb-12 max-w-3xl">
        <p className="mono-label section-kicker">AI Detection</p>
        <h2 className="mt-5 text-4xl font-light leading-tight tracking-[-0.04em] text-[var(--text-strong)] md:text-6xl">
          Every RFQ, read.
          <br />
          Every lead, captured.
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <GlassCard className={isDark ? "relative overflow-hidden border-white/8 bg-white/[0.03]" : "relative overflow-hidden border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.74)]"} padding="lg">
          <div className="scan-line pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-[rgba(0,201,167,0.16)] to-transparent blur-xl" />
          <p className="mono-label">RAW_EMAIL_THREAD</p>
          <div className="mt-6 space-y-4 text-[15px] leading-8 text-[var(--text-soft)]">
            <p><span className="text-[var(--text-muted-landing)]">From:</span> procurement@novacomponents.example.com</p>
            <p><span className="text-[var(--text-muted-landing)]">Subject:</span> RFQ 98234-A - Titanium Grade 5</p>
            <p>
              Please provide a quote for <span className="ai-highlight rounded px-1 py-0.5 border border-transparent transition-colors">500 units</span> of
              <span className="ai-highlight ml-1 rounded px-1 py-0.5 border border-transparent transition-colors">SS Pipe 6mm</span>,
              <span className="ai-highlight ml-1 rounded px-1 py-0.5 border border-transparent transition-colors">MS Angle 50x50</span>, and related items for
              <span className="ai-highlight ml-1 rounded px-1 py-0.5 border border-transparent transition-colors">Nova Components India</span>.
            </p>
            <p>
              Our deadline is <span className="ai-highlight rounded px-1 py-0.5 border border-transparent transition-colors">this Friday</span>. Specs attached in
              <span className="ai-highlight ml-1 rounded px-1 py-0.5 border border-transparent transition-colors">3 documents</span>.
            </p>
          </div>
        </GlassCard>

        <GlassCard className={isDark ? "ai-output-shell border-white/8 bg-white/[0.04]" : "ai-output-shell border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.82)]"} padding="lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="glow-dot" />
              <span className="mono-label text-[var(--accent-teal)]">RFQ DETECTED</span>
            </div>
            <span className="pill pill-teal">conf: 97%</span>
          </div>

          <div className="mt-6 space-y-3">
            {OUTPUT_FIELDS.map(([label, value]) => (
              <div key={label} className={`ai-output-row flex flex-col gap-1 rounded-[14px] border px-4 py-3 md:flex-row md:items-center md:justify-between ${isDark ? "border-white/8 bg-black/12" : "border-[rgba(17,24,39,0.08)] bg-[rgba(247,248,250,0.9)]"}`}>
                <span className="mono-label">{label}</span>
                <span className="text-sm text-[var(--text-strong)] md:text-right">{value}</span>
              </div>
            ))}
          </div>

          <div className="ai-output-row mt-5 rounded-[16px] border border-[rgba(0,201,167,0.18)] bg-[rgba(0,201,167,0.08)] px-4 py-3 text-sm text-[var(--text-strong)]">
            Lead created {"->"} RFQ workflow open
          </div>
        </GlassCard>
      </div>
    </section>
  );
}
