"use client";

import Link from "next/link";
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/auth-context";

const HERO_STATS = [
  { value: "94%", label: "RFQ Detection" },
  { value: "3.2x", label: "Faster Quotes" },
  { value: "40%", label: "Revenue Lift" }
];

const DAILY_QUOTES = [
  "Small follow-ups close big deals.",
  "Momentum compounds when the next step is clear.",
  "Clarity in the pipeline creates confidence in the close.",
  "Every response sent on time protects revenue.",
  "Consistency in execution beats chaos in intention.",
  "The fastest team wins when the system stays calm.",
  "Today’s discipline becomes tomorrow’s conversion."
];

const CARDS = [
  {
    id: "rfq",
    tone: "teal",
    label: "RFQ DETECTED",
    value: "Alpha Automotive Pvt Ltd",
    sub: "SS Pipe 6mm · 200 units",
    meta: [{ k: "conf", v: "97%", vColor: "rgba(0,201,167,0.7)" }, { k: null, v: "just now" }],
    extra: null,
    radius: 235,
    startAngle: 225,
    speed: 14,
    zLayer: -18,
    parallaxScale: 0.1
  },
  {
    id: "quote",
    tone: "blue",
    label: "QUOTATION READY",
    value: "₹4,82,000",
    sub: "4 line items · PDF generated",
    meta: [{ k: "margin", v: "18.4%", vColor: "rgba(107,175,248,0.65)" }, { k: null, v: "2m ago" }],
    extra: null,
    radius: 275,
    startAngle: 315,
    speed: 14,
    zLayer: -10,
    parallaxScale: 0.12
  },
  {
    id: "vendor",
    tone: "teal",
    label: "VENDOR MATCH",
    value: "Orion Precision Supplies",
    sub: "+ 2 alternates found",
    meta: [{ k: "AI matched", v: null }, { k: null, v: "3 vendors" }],
    extra: "score",
    radius: 235,
    startAngle: 45,
    speed: 14,
    zLayer: -18,
    parallaxScale: 0.1
  },
  {
    id: "health",
    tone: "amber",
    label: "DEAL HEALTH",
    value: "Follow-up needed",
    sub: null,
    meta: [{ k: "last contact", v: null }, { k: null, v: "4d ago", vColor: "rgba(248,187,74,0.6)" }],
    extra: "bar",
    radius: 275,
    startAngle: 135,
    speed: 14,
    zLayer: -10,
    parallaxScale: 0.1
  }
];

const T = {
  teal: {
    border: "rgba(0,201,167,0.22)",
    iconBg: "rgba(0,201,167,0.11)",
    iconClr: "#00C9A7",
    dot: "#00C9A7",
    dotGlow: "rgba(0,201,167,0.7)",
    label: "rgba(0,201,167,0.55)",
    scoreBg: "rgba(0,201,167,0.10)",
    scoreBdr: "rgba(0,201,167,0.22)",
    scoreClr: "#00C9A7"
  },
  blue: {
    border: "rgba(61,142,245,0.22)",
    iconBg: "rgba(61,142,245,0.11)",
    iconClr: "#6BAFF8",
    dot: "#3D8EF5",
    dotGlow: "rgba(61,142,245,0.7)",
    label: "rgba(107,175,248,0.55)",
    scoreBg: "rgba(61,142,245,0.10)",
    scoreBdr: "rgba(61,142,245,0.22)",
    scoreClr: "#6BAFF8"
  },
  amber: {
    border: "rgba(248,187,74,0.22)",
    iconBg: "rgba(248,187,74,0.11)",
    iconClr: "#F8BB4A",
    dot: "#F8BB4A",
    dotGlow: "rgba(248,187,74,0.7)",
    label: "rgba(248,187,74,0.55)",
    scoreBg: "rgba(248,187,74,0.10)",
    scoreBdr: "rgba(248,187,74,0.22)",
    scoreClr: "#F8BB4A"
  }
};

function PulseDot({ tone }) {
  const t = T[tone];
  return (
    <motion.span
      style={{
        width: 6,
        height: 6,
        borderRadius: "50%",
        display: "inline-block",
        background: t.dot
      }}
      animate={{ opacity: [1, 0.3, 1], scale: [1, 0.6, 1] }}
      transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

const SatelliteCard = forwardRef(function SatelliteCard({ card, isDark }, ref) {
  const t = T[card.tone];

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: 198,
        willChange: "transform, opacity",
        transformStyle: "preserve-3d",
        transformOrigin: "center center",
        borderRadius: 16,
        padding: "14px 16px 14px",
        background: isDark
          ? "linear-gradient(180deg, rgba(30,38,60,0.94) 0%, rgba(18,24,40,0.9) 100%)"
          : "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(244,247,252,0.92) 100%)",
        border: `0.5px solid ${isDark ? t.border.replace("0.22", "0.34") : t.border}`,
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        boxShadow: isDark
          ? "0 18px 42px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(255,255,255,0.04)"
          : "0 20px 42px rgba(15,23,42,0.1), inset 0 1px 0 rgba(255,255,255,0.92)",
        cursor: "default"
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 1,
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.24), transparent)",
          borderRadius: "16px 16px 0 0",
          pointerEvents: "none"
        }}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <div style={{ display: "flex", minWidth: 0, alignItems: "center", gap: 8 }}>
          <PulseDot tone={card.tone} />
          <p
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "9px",
              fontWeight: 500,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: isDark ? t.label.replace("0.55", "0.9") : t.iconClr,
              margin: 0
            }}
          >
            {card.label}
          </p>
        </div>
        {card.extra === "score" ? (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              background: t.scoreBg,
              border: `0.5px solid ${t.scoreBdr}`,
              borderRadius: 8,
              padding: "2px 8px",
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              fontWeight: 500,
              color: isDark ? "#ecf4ff" : t.iconClr
            }}
          >
            94
          </span>
        ) : (
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              color: isDark ? "rgba(230,240,255,0.88)" : "rgba(55,65,81,0.78)"
            }}
          >
            live
          </span>
        )}
      </div>

      <p style={{ fontSize: 15, fontWeight: 600, color: isDark ? "rgba(250,252,255,1)" : "rgba(9,17,31,0.96)", margin: 0, lineHeight: 1.35 }}>
        {card.value}
      </p>

      {card.sub ? (
        <p style={{ fontSize: 11, color: isDark ? "rgba(220,231,248,0.84)" : "rgba(55,65,81,0.8)", margin: "4px 0 0", lineHeight: 1.45 }}>{card.sub}</p>
      ) : null}

      {card.extra === "bar" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 10 }}>
          <div style={{ flex: 1, height: 2, borderRadius: 100, background: isDark ? "rgba(255,255,255,0.07)" : "rgba(15,23,42,0.08)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: "73%", borderRadius: 100, background: "linear-gradient(90deg, #F8BB4A, #EF9F27)" }} />
          </div>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, fontWeight: 500, color: "#F8BB4A" }}>73%</span>
        </div>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: 8,
          marginTop: card.extra === "bar" ? 10 : 12,
          paddingTop: 10,
          borderTop: isDark ? "0.5px solid rgba(255,255,255,0.14)" : "0.5px solid rgba(17,24,39,0.08)",
          fontFamily: "var(--font-mono)",
          fontSize: "9.5px",
          color: isDark ? "rgba(190,208,232,0.78)" : "rgba(55,65,81,0.76)"
        }}
      >
        <div style={{ display: "flex", gap: 5, minWidth: 0 }}>
          <span>{card.meta[0].k}</span>
          {card.meta[0].v ? <span style={{ color: card.meta[0].vColor ?? "inherit" }}>{card.meta[0].v}</span> : null}
        </div>
        <span style={{ color: card.meta[1].vColor ?? "inherit" }}>{card.meta[1].v}</span>
      </div>
    </div>
  );
});

function OrbRings() {
  const rings = [
    { size: 176, color: "rgba(255,255,255,0.12)", duration: 18, dir: 1, dashed: false, width: 0.9, glow: "0 0 8px rgba(255,255,255,0.03)", depth: 0.975, outer: false },
    { size: 286, color: "rgba(61,142,245,0.13)", duration: 28, dir: -1, dashed: true, width: 0.9, glow: "0 0 12px rgba(61,142,245,0.04)", depth: 0.965, outer: false },
    { size: 468, color: "rgba(255,255,255,0.14)", duration: 42, dir: 1, dashed: false, width: 0.95, glow: "0 0 14px rgba(255,255,255,0.04)", depth: 0.95, outer: false },
    { size: 760, color: "rgba(61,142,245,0.3)", duration: 58, dir: -1, dashed: true, width: 1.25, glow: "0 0 30px rgba(61,142,245,0.14)", depth: 0.935, outer: true },
    { size: 1080, color: "rgba(0,201,167,0.3)", duration: 78, dir: 1, dashed: false, width: 1.25, glow: "0 0 32px rgba(0,201,167,0.14)", depth: 0.92, outer: true },
    { size: 1460, color: "rgba(255,255,255,0.28)", duration: 98, dir: -1, dashed: true, width: 1.15, glow: "0 0 28px rgba(255,255,255,0.1)", depth: 0.91, outer: true },
    { size: 1860, color: "rgba(61,142,245,0.26)", duration: 122, dir: 1, dashed: false, width: 1.15, glow: "0 0 28px rgba(61,142,245,0.1)", depth: 0.9, outer: true }
  ];

  return (
    <>
      {rings.map((ring, index) => (
        <motion.div
          key={index}
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: ring.size,
            height: ring.size,
            marginLeft: -ring.size / 2,
            marginTop: -ring.size / 2,
            borderRadius: "50%",
            border: `${ring.width}px solid ${ring.color}`,
            borderStyle: ring.dashed ? "dashed" : "solid",
            boxShadow: ring.glow,
            pointerEvents: "none",
            transform: `scaleY(${ring.depth})`
          }}
          animate={{
            rotate: ring.dir === 1 ? 360 : -360,
            opacity: ring.outer ? [0.55, 0.95, 0.62, 0.9, 0.55] : [0.76, 0.9, 0.76],
            scale: ring.outer ? [1, 1.004, 1] : 1
          }}
          transition={{
            rotate: { duration: ring.duration, repeat: Infinity, ease: "linear" },
            opacity: { duration: ring.outer ? 5.8 : 9, repeat: Infinity, ease: "easeInOut" },
            scale: { duration: ring.outer ? 6.5 : 0, repeat: Infinity, ease: "easeInOut" }
          }}
        />
      ))}
    </>
  );
}

const ORBIT_ICONS = [
  { ringSize: 760, duration: 58, dir: -1, depth: 0.935, anchor: "top", tone: "blue", type: "customer" },
  { ringSize: 760, duration: 58, dir: -1, depth: 0.935, anchor: "right", tone: "teal", type: "document" },
  { ringSize: 760, duration: 58, dir: -1, depth: 0.935, anchor: "bottom", tone: "white", type: "thread" },
  { ringSize: 760, duration: 58, dir: -1, depth: 0.935, anchor: "left", tone: "blue", type: "quote" },
  { ringSize: 1080, duration: 78, dir: 1, depth: 0.92, anchor: "top", tone: "teal", type: "vendor" },
  { ringSize: 1080, duration: 78, dir: 1, depth: 0.92, anchor: "right", tone: "blue", type: "product" },
  { ringSize: 1080, duration: 78, dir: 1, depth: 0.92, anchor: "bottom", tone: "teal", type: "mail" },
  { ringSize: 1080, duration: 78, dir: 1, depth: 0.92, anchor: "left", tone: "white", type: "deal" },
  { ringSize: 1460, duration: 98, dir: -1, depth: 0.91, anchor: "top", tone: "white", type: "industry" },
  { ringSize: 1460, duration: 98, dir: -1, depth: 0.91, anchor: "right", tone: "blue", type: "bill" },
  { ringSize: 1460, duration: 98, dir: -1, depth: 0.91, anchor: "bottom", tone: "teal", type: "inventory" },
  { ringSize: 1460, duration: 98, dir: -1, depth: 0.91, anchor: "left", tone: "white", type: "timeline" },
  { ringSize: 1860, duration: 122, dir: 1, depth: 0.9, anchor: "top", tone: "blue", type: "factory" },
  { ringSize: 1860, duration: 122, dir: 1, depth: 0.9, anchor: "right", tone: "teal", type: "analytics" },
  { ringSize: 1860, duration: 122, dir: 1, depth: 0.9, anchor: "bottom", tone: "white", type: "contact" },
  { ringSize: 1860, duration: 122, dir: 1, depth: 0.9, anchor: "left", tone: "blue", type: "invoice" },
  { ringSize: 1080, duration: 78, dir: 1, depth: 0.92, anchor: "top", tone: "white", type: "partnership" }
];

function OrbitIconGlyph({ type }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.6",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  };

  switch (type) {
    case "customer":
      return (
        <>
          <path {...common} d="M8.5 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
          <path {...common} d="M15.8 13.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z" />
          <path {...common} d="M5.5 18.5c.7-2.5 2.7-3.9 5.9-3.9s5.1 1.4 5.8 3.9" />
        </>
      );
    case "document":
      return (
        <>
          <path {...common} d="M8 4.5h7l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2Z" />
          <path {...common} d="M15 4.5v4h4M9.5 12h6M9.5 15.5h4.5" />
        </>
      );
    case "vendor":
      return (
        <>
          <path {...common} d="M6 19.5h12M8 19.5V7.5m8 12V7.5M6 7.5l6-4 6 4" />
          <path {...common} d="M10.5 11v1.8m3-1.8v4.4" />
        </>
      );
    case "product":
      return (
        <>
          <path {...common} d="M12 4.5 19 8v8L12 19.5 5 16V8l7-3.5Z" />
          <path {...common} d="M12 12.2 19 8M12 12.2 5 8M12 12.2v7.3" />
        </>
      );
    case "industry":
      return (
        <>
          <path {...common} d="M6 19.5V9.5l5-3v13M11 12.5h7v7M14.5 12.5V9l3-2v5.5" />
        </>
      );
    case "bill":
      return (
        <>
          <path {...common} d="M8 5.5h8l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2Z" />
          <path {...common} d="M15 5.5v4h4M9.5 12.5H17M9.5 16H14" />
        </>
      );
    case "thread":
      return (
        <>
          <path {...common} d="M7 7.5h10M7 11.5h7M7 15.5h8" />
          <circle cx="4.5" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="11.5" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="15.5" r="0.8" fill="currentColor" stroke="none" />
        </>
      );
    case "quote":
      return (
        <>
          <path {...common} d="M8 4.5h8l4 4v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" />
          <path {...common} d="M15 4.5v4h4M9.5 12h7M9.5 15.5h5" />
          <path {...common} d="M9.5 9.5h3" />
        </>
      );
    case "mail":
      return (
        <>
          <path {...common} d="M4 7.5h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z" />
          <path {...common} d="m4 8 8 5 8-5" />
        </>
      );
    case "deal":
      return (
        <>
          <path {...common} d="M12 4.5 19 8v8L12 19.5 5 16V8l7-3.5Z" />
          <path {...common} d="M9 12.2h6M12 9.2v6" />
        </>
      );
    case "inventory":
      return (
        <>
          <path {...common} d="M6 8.5h12M6 13h12M6 17.5h12" />
          <path {...common} d="M4.5 6.5h2v4h-2zM17.5 11h2v4h-2zM9.5 15.5h2v4h-2z" />
        </>
      );
    case "timeline":
      return (
        <>
          <path {...common} d="M6 12h12" />
          <circle cx="8" cy="12" r="1.4" />
          <circle cx="12" cy="12" r="1.4" />
          <circle cx="16" cy="12" r="1.4" />
        </>
      );
    case "factory":
      return (
        <>
          <path {...common} d="M5 19.5V9.5l5 3V9.5l5 3V6.5l4 2.5v10.5Z" />
          <path {...common} d="M9 19.5v-3m4 3v-3m4 3v-3" />
        </>
      );
    case "analytics":
      return (
        <>
          <path {...common} d="M6 18.5V12m6 6.5V8m6 10.5V14" />
          <path {...common} d="M4 20.5h16" />
        </>
      );
    case "contact":
      return (
        <>
          <circle cx="12" cy="9" r="3" {...common} />
          <path {...common} d="M6 18.5c1-2.4 3-3.8 6-3.8s5 1.4 6 3.8" />
        </>
      );
    case "invoice":
      return (
        <>
          <path {...common} d="M8 5.5h8l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2Z" />
          <path {...common} d="M15 5.5v4h4M9.5 12.5H17M9.5 16H14M9.5 9.5h2" />
        </>
      );
    case "partnership":
      return (
        <>
          <path {...common} d="M7.5 12.5 10 10a2.2 2.2 0 0 1 3.1 0l1.4 1.4a2 2 0 0 0 2.8 0l1.2-1.2" />
          <path {...common} d="M5.5 10.5 7.8 8.2a2 2 0 0 1 2.8 0l1.1 1.1" />
          <path {...common} d="M18.5 13.5 16.2 15.8a2 2 0 0 1-2.8 0l-1.1-1.1" />
          <path {...common} d="M9 14.5 11 16.5M11.5 13.2l2.1 2.1" />
        </>
      );
    default:
      return null;
  }
}

function OrbitSatellites({ isDark }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      {ORBIT_ICONS.map((item) => {
        const toneClass =
          item.tone === "teal"
            ? isDark
              ? "text-[rgba(168,249,231,0.96)] border-[rgba(0,201,167,0.26)] bg-[rgba(9,20,24,0.62)] shadow-[0_0_22px_rgba(0,201,167,0.16)]"
              : "text-[rgba(11,110,95,0.94)] border-[rgba(15,174,150,0.18)] bg-[rgba(236,251,247,0.96)] shadow-[0_10px_24px_rgba(15,174,150,0.08)]"
            : item.tone === "blue"
              ? isDark
                ? "text-[rgba(205,230,255,0.96)] border-[rgba(61,142,245,0.26)] bg-[rgba(10,18,30,0.62)] shadow-[0_0_22px_rgba(61,142,245,0.16)]"
                : "text-[rgba(29,78,216,0.9)] border-[rgba(47,111,228,0.18)] bg-[rgba(238,245,255,0.98)] shadow-[0_10px_24px_rgba(47,111,228,0.08)]"
              : isDark
                ? "text-[rgba(245,248,255,0.94)] border-white/20 bg-[rgba(20,24,34,0.58)] shadow-[0_0_18px_rgba(255,255,255,0.08)]"
                : "text-[rgba(31,41,55,0.84)] border-[rgba(17,24,39,0.1)] bg-[rgba(255,255,255,0.96)] shadow-[0_10px_20px_rgba(15,23,42,0.08)]";

        const anchorStyle =
          item.anchor === "top"
            ? { left: "50%", top: -18, transform: "translateX(-50%)" }
            : item.anchor === "right"
              ? { right: -18, top: "50%", transform: "translateY(-50%)" }
              : item.anchor === "bottom"
                ? { left: "50%", bottom: -18, transform: "translateX(-50%)" }
                : { left: -18, top: "50%", transform: "translateY(-50%)" };

        return (
          <motion.div
            key={`${item.ringSize}-${item.type}-${item.anchor}`}
            className="absolute left-1/2 top-1/2"
            style={{
              width: item.ringSize,
              height: item.ringSize,
              marginLeft: -item.ringSize / 2,
              marginTop: -item.ringSize / 2,
              transform: `scaleY(${item.depth})`
            }}
            animate={{ rotate: item.dir === 1 ? 360 : -360 }}
            transition={{ duration: item.duration, repeat: Infinity, ease: "linear" }}
          >
            <motion.div
              className={`absolute flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md ${toneClass}`}
              style={anchorStyle}
              animate={{ rotate: item.dir === 1 ? -360 : 360 }}
              transition={{ duration: item.duration, repeat: Infinity, ease: "linear" }}
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" aria-hidden="true">
                <OrbitIconGlyph type={item.type} />
              </svg>
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}

function OrbitTracks() {
  return (
    <div className="pointer-events-none absolute inset-0 z-[1]">
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 860 560" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="orbitTrackTeal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(0,201,167,0.04)" />
            <stop offset="35%" stopColor="rgba(0,201,167,0.34)" />
            <stop offset="65%" stopColor="rgba(125,211,252,0.28)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.06)" />
          </linearGradient>
          <linearGradient id="orbitTrackBlue" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(61,142,245,0.05)" />
            <stop offset="40%" stopColor="rgba(61,142,245,0.32)" />
            <stop offset="75%" stopColor="rgba(255,255,255,0.18)" />
            <stop offset="100%" stopColor="rgba(61,142,245,0.06)" />
          </linearGradient>
          <filter id="orbitGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <ellipse cx="430" cy="280" rx="235" ry="160" stroke="url(#orbitTrackTeal)" strokeWidth="1.5" filter="url(#orbitGlow)" />
        <ellipse cx="430" cy="280" rx="275" ry="187" stroke="url(#orbitTrackBlue)" strokeWidth="1.5" filter="url(#orbitGlow)" />
        <ellipse cx="430" cy="280" rx="235" ry="160" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" strokeDasharray="5 14" />
        <ellipse cx="430" cy="280" rx="275" ry="187" stroke="rgba(255,255,255,0.06)" strokeWidth="0.8" strokeDasharray="4 16" />
      </svg>
    </div>
  );
}

function AIOrb() {
  return (
    <motion.div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 40,
        pointerEvents: "none"
      }}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        style={{
          position: "absolute",
          inset: -54,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(61,142,245,0.14) 0%, rgba(0,201,167,0.06) 34%, transparent 72%)"
        }}
        animate={{ opacity: [0.42, 0.82, 0.42], scale: [0.98, 1.04, 0.98] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
      />

      <motion.div
        style={{
          position: "absolute",
          width: 186,
          height: 186,
          borderRadius: "50%",
          border: "1px solid rgba(125,211,252,0.08)",
          boxShadow: "0 0 0 1px rgba(255,255,255,0.02), inset 0 0 34px rgba(61,142,245,0.06)"
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            border: "1px dashed rgba(125,211,252,0.14)"
          }}
        />
      </motion.div>

      <motion.div
        style={{
          position: "absolute",
          width: 142,
          height: 142,
          borderRadius: "50%",
          border: "1px solid rgba(0,201,167,0.12)"
        }}
        animate={{ rotate: -360 }}
        transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
      >
        <div
          style={{
            position: "absolute",
            inset: 10,
            borderRadius: "50%",
            border: "1px solid rgba(255,255,255,0.07)"
          }}
        />
      </motion.div>

      <div
        style={{
          width: 116,
          height: 116,
          borderRadius: "50%",
          background: "radial-gradient(circle at 50% 28%, rgba(233,246,255,0.9) 0%, rgba(150,208,255,0.28) 16%, rgba(17,26,44,0.98) 52%, rgba(6,10,18,1) 100%)",
          border: "1px solid rgba(160,220,255,0.16)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.16), inset 0 0 28px rgba(61,142,245,0.12), 0 0 30px rgba(61,142,245,0.12)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.1), transparent 58%)"
          }}
        />
        <motion.div
          style={{
            position: "absolute",
            left: "50%",
            top: -18,
            width: 44,
            height: 152,
            transform: "translateX(-50%)",
            borderRadius: 999,
            background: "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.72) 36%, rgba(125,211,252,0.12) 68%, rgba(255,255,255,0) 100%)",
            filter: "blur(8px)",
            opacity: 0.72
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
        />
        <div
          style={{
            textAlign: "center",
            fontFamily: "var(--font-heading)",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: "rgba(242,247,255,0.96)",
            lineHeight: 1.2,
            textShadow: "0 0 22px rgba(125,211,252,0.18)",
            userSelect: "none",
            position: "relative",
            zIndex: 2
          }}
        >
          AI Sales
          <br />
          COPILOT
        </div>
      </div>

      <motion.div
        style={{
          position: "absolute",
          inset: -20,
          borderRadius: "50%",
          border: "1px solid rgba(125,211,252,0.12)"
        }}
        animate={{ scale: [1, 1.08, 1], opacity: [0.32, 0.12, 0.32] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: "easeOut" }}
      />
    </motion.div>
  );
}

function HeroSequenceCards({ isDark }) {
  const containerRef = useRef(null);
  const cardRefs = useRef([]);
  const mouseRef = useRef({ x: 0, y: 0 });
  const smoothRef = useRef({ x: 0, y: 0 });
  const anglesRef = useRef(CARDS.map((card) => card.startAngle));
  const rafRef = useRef(0);
  const lastRef = useRef(0);

  const lerp = (a, b, t) => a + (b - a) * t;

  const onMouseMove = useCallback((event) => {
    const element = containerRef.current;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    mouseRef.current = {
      x: ((event.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((event.clientY - rect.top) / rect.height - 0.5) * 2
    };
  }, []);

  const onMouseLeave = useCallback(() => {
    mouseRef.current = { x: 0, y: 0 };
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;

    element.addEventListener("mousemove", onMouseMove);
    element.addEventListener("mouseleave", onMouseLeave);

    function tick(now) {
      const dt = Math.min((now - lastRef.current) / 1000, 0.05);
      lastRef.current = now;

      smoothRef.current.x = lerp(smoothRef.current.x, mouseRef.current.x, 0.055);
      smoothRef.current.y = lerp(smoothRef.current.y, mouseRef.current.y, 0.055);

      const { x: ox, y: oy } = smoothRef.current;
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const cx = width / 2;
      const cy = height / 2;

      CARDS.forEach((card, index) => {
        const cardElement = cardRefs.current[index];
        if (!cardElement) return;

        anglesRef.current[index] += card.speed * dt;
        const radians = (anglesRef.current[index] * Math.PI) / 180;
        const rx = card.radius;
        const ry = card.radius * 0.68;

        const bx = cx + Math.cos(radians) * rx;
        const by = cy + Math.sin(radians) * ry;

        const depthFactor = card.parallaxScale;
        const px = ox * depthFactor * 28;
        const py = oy * depthFactor * 18;
        const depthScale = 0.92 + (Math.sin(radians) + 1) * 0.06;
        const opacity = 0.7 + (Math.sin(radians) + 1) * 0.12;
        const zIndex = 20 + Math.round((Math.sin(radians) + 1) * 6);
        const tiltX = oy * 1.1;
        const tiltY = ox * 1.4;

        cardElement.style.transform = `translate3d(${bx - cx + px - 88}px, ${by - cy + py - 52}px, 0px) scale(${depthScale.toFixed(4)}) rotateX(${(-tiltX).toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`;
        cardElement.style.opacity = opacity.toFixed(2);
        cardElement.style.zIndex = String(zIndex);
      });

      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      element.removeEventListener("mousemove", onMouseMove);
      element.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [onMouseLeave, onMouseMove]);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-20 hidden lg:block"
      style={{ perspective: "900px", perspectiveOrigin: "50% 50%" }}
    >
      <OrbRings />
      <OrbitSatellites isDark={isDark} />
      <OrbitTracks />
      <AIOrb />
      {CARDS.map((card, index) => (
        <SatelliteCard
          key={card.id}
          card={card}
          isDark={isDark}
          ref={(element) => {
            cardRefs.current[index] = element;
          }}
        />
      ))}
    </div>
  );
}

function HeroOrbVisual({ isDark }) {
  return (
    <div className="relative mx-auto w-full max-w-[860px] overflow-visible pt-6">
      <div className={`absolute left-1/2 top-[-120px] h-[920px] w-[920px] -translate-x-1/2 rounded-full blur-[36px] ${isDark ? "bg-[radial-gradient(circle,rgba(61,142,245,0.11)_0%,rgba(61,142,245,0.05)_26%,transparent_70%)]" : "bg-[radial-gradient(circle,rgba(47,111,228,0.12)_0%,rgba(47,111,228,0.06)_26%,transparent_70%)]"}`} />
      <div className={`absolute left-1/2 top-[-260px] h-[1680px] w-[1680px] -translate-x-1/2 rounded-full ${isDark ? "border border-[rgba(255,255,255,0.06)]" : "border border-[rgba(17,24,39,0.04)]"}`} />
      <div className={`absolute left-1/2 top-[-260px] h-[1680px] w-[1680px] -translate-x-1/2 rounded-full blur-[150px] ${isDark ? "bg-[radial-gradient(circle,rgba(0,201,167,0.06)_0%,rgba(61,142,245,0.04)_34%,transparent_72%)]" : "bg-[radial-gradient(circle,rgba(15,174,150,0.08)_0%,rgba(47,111,228,0.05)_34%,transparent_72%)]"}`} />
      <div className="absolute right-[8%] top-10 h-[280px] w-[280px] rounded-full bg-[var(--accent-teal)]/12 blur-[96px]" />

      <motion.div
        initial={{ opacity: 0, x: 42 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative min-h-[560px] overflow-visible"
      >
        <div className={`absolute inset-0 rounded-[40px] ${isDark ? "bg-[radial-gradient(circle_at_50%_46%,rgba(61,142,245,0.12),transparent_30%),radial-gradient(circle_at_50%_52%,rgba(0,201,167,0.06),transparent_22%)]" : "bg-[radial-gradient(circle_at_50%_46%,rgba(47,111,228,0.14),transparent_30%),radial-gradient(circle_at_50%_52%,rgba(15,174,150,0.08),transparent_22%)]"}`} />

        <div className="relative flex min-h-[560px] items-center justify-center overflow-visible">
          <HeroSequenceCards isDark={isDark} />
        </div>

          <div className="relative z-30 mt-10 grid gap-4 sm:grid-cols-3">
            {[
              ["RFQ_SIGNAL", "12 live"],
              ["AI_QUEUE", "34 actions"],
            ["QUOTE_FLOW", "08 ready"]
          ].map(([label, value], index) => (
            <div
              key={label}
              className={`glass min-h-[112px] rounded-[var(--radius-card)] p-4 ${isDark ? "border-white/8 bg-white/[0.03]" : "border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.76)]"} ${index === 1 ? "sm:translate-y-1" : ""}`}
            >
              <p className="mono-label">{label}</p>
              <p className="mt-3 text-lg text-[var(--text-strong)]">{value}</p>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

export default function HeroSection({ isDark }) {
  const { user } = useAuth();
  const fullName = String(user?.fullName ?? user?.full_name ?? user?.name ?? "").trim();
  const firstName = fullName ? fullName.split(/\s+/).filter(Boolean)[0] : "";
  const isLoggedIn = Boolean(user);
  const [greeting, setGreeting] = useState("Hello");
  const [dailyQuote, setDailyQuote] = useState(DAILY_QUOTES[0]);
  const primaryHref = isLoggedIn ? "/dashboard" : "/login";
  const primaryLabel = isLoggedIn ? "Dashboard" : "Log in";

  useEffect(() => {
    function updateGreeting() {
      const hour = new Date().getHours();
      if (hour < 12) {
        setGreeting("Good morning");
      } else if (hour < 17) {
        setGreeting("Good afternoon");
      } else {
        setGreeting("Good evening");
      }
    }

    updateGreeting();
    const timer = window.setInterval(updateGreeting, 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const now = new Date();
    const dayIndex = Math.floor(
      (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) /
        86400000
    );
    setDailyQuote(DAILY_QUOTES[dayIndex % DAILY_QUOTES.length]);
  }, []);

  return (
    <section className="relative overflow-visible pt-10 lg:pt-16">
      <div className="grid items-center gap-14 overflow-visible lg:grid-cols-[0.92fr_1.08fr] lg:gap-16">
        <div className="relative z-30 text-center lg:text-left">
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex"
          >
            <span className={`glass rounded-full px-3 py-1.5 ${isDark ? "" : "border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.78)]"}`}>
              <span className="mono-label text-[var(--text-soft)]">AI_POWERED · Industrial Operating System</span>
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 text-[3.3rem] font-light leading-[0.94] tracking-[-0.06em] text-[var(--text-strong)] md:text-[5.6rem]"
          >
            {isLoggedIn ? (
              <>
                {greeting},{" "}
                <span className="text-gradient-encon font-[family-name:var(--font-accent)] font-semibold normal-case not-italic tracking-[-0.03em]">
                  {firstName || "there"}
                </span>
                .
                <br />
                Let&apos;s move with
                <br />
                clarity.
              </>
            ) : (
              <>
                Your industrial sales
                <br />
                operation, under one
                <br />
                <span className="text-gradient-encon">intelligence.</span>
              </>
            )}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[var(--text-soft)] md:text-xl lg:mx-0 lg:max-w-xl"
          >
            {isLoggedIn
              ? dailyQuote
              : "From RFQ email to closed invoice, every step automated and every deal visible. Purpose-built for B2B industrial teams."}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mt-10 flex flex-col items-center gap-4 sm:flex-row lg:justify-start"
          >
            <Link
              href={primaryHref}
              className="group inline-flex min-w-[250px] items-center justify-center gap-3 rounded-full border border-[rgba(0,201,167,0.3)] bg-[rgba(0,201,167,0.12)] px-6 py-4 text-sm font-medium text-[var(--accent-teal)] transition hover:border-[rgba(0,201,167,0.45)] hover:bg-[rgba(0,201,167,0.16)] hover:shadow-[0_0_32px_rgba(0,201,167,0.25)]"
            >
              <span>{primaryLabel}</span>
              <span
                aria-hidden="true"
                className={`ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[rgba(0,201,167,0.26)] transition duration-300 group-hover:translate-x-0.5 group-hover:border-[rgba(0,201,167,0.42)] ${isDark ? "bg-[rgba(255,255,255,0.06)] group-hover:bg-[rgba(255,255,255,0.1)]" : "bg-[rgba(255,255,255,0.82)] group-hover:bg-[rgba(236,251,247,0.92)]"}`}
              >
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 14L14 6" />
                  <path d="M7.75 6H14v6.25" />
                </svg>
              </span>
            </Link>

            <Link
              href={isLoggedIn ? "/dashboard" : "#platform"}
              className="group inline-flex items-center justify-center gap-3 text-sm text-[var(--text-soft)] transition hover:text-[var(--text-strong)]"
            >
              <span>{isLoggedIn ? "Open workflow" : "Watch the demo"}</span>
              <span
                aria-hidden="true"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition duration-300 group-hover:translate-x-0.5 ${isDark ? "border-white/10 bg-white/[0.04] group-hover:border-white/18 group-hover:bg-white/[0.08]" : "border-[rgba(17,24,39,0.08)] bg-[rgba(255,255,255,0.82)] group-hover:border-[rgba(17,24,39,0.12)] group-hover:bg-[rgba(246,248,252,0.96)]"}`}
              >
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 translate-x-[1px]" fill="currentColor" aria-hidden="true">
                  <path d="M7 5.75c0-.66.73-1.06 1.28-.7l6.33 4.25a.83.83 0 0 1 0 1.4L8.28 14.95A.83.83 0 0 1 7 14.25V5.75Z" />
                </svg>
              </span>
            </Link>
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className={`mx-auto mt-6 max-w-2xl font-[family-name:var(--font-mono)] text-[11px] font-medium uppercase tracking-[0.18em] lg:mx-0 ${isDark ? "text-[rgba(192,208,232,0.72)]" : "text-[rgba(55,65,81,0.62)]"}`}
          >
            {isLoggedIn
              ? "LIVE RFQ QUEUE · VENDOR INTELLIGENCE · QUOTE FLOW · AI COPILOT"
              : "USED BY B2B INDUSTRIAL TEAMS · MANUFACTURING · TRADING · ENGINEERING SUPPLY"}
          </motion.p>

          <div className="mt-12 grid max-w-md grid-cols-3 gap-5 mx-auto lg:mx-0 lg:max-w-none">
            {HERO_STATS.map((item, index) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.8 + index * 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="text-center lg:text-left"
              >
                <p className="text-2xl font-light text-[var(--text-strong)] md:text-3xl">{item.value}</p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.22em] text-[var(--text-dim)]">
                  {item.label}
                </p>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="relative z-10 overflow-visible">
          <HeroOrbVisual isDark={isDark} />
        </div>
      </div>
    </section>
  );
}
