"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring } from "framer-motion";
import { useMemo } from "react";
import DarkVeil from "@/components/background/dark-veil";

const orbitCards = [
  {
    label: "RFQ_DETECTED",
    title: "Aerospace Fasteners",
    meta: "Confidence 98.4%",
    className: "left-[6%] top-[18%] md:left-[10%] md:top-[14%]",
    accent: "from-[#00c9a7]/22 to-transparent"
  },
  {
    label: "VENDOR_MATCH",
    title: "Titan Alloy Systems",
    meta: "Top fit 94%",
    className: "right-[5%] top-[16%] md:right-[10%] md:top-[12%]",
    accent: "from-[#3d8ef5]/22 to-transparent"
  },
  {
    label: "QUOTE_READY",
    title: "QT-20841 / PDF",
    meta: "Ready to send",
    className: "left-[10%] bottom-[14%] md:left-[14%] md:bottom-[12%]",
    accent: "from-[#f8bb4a]/20 to-transparent"
  },
  {
    label: "INVOICE_SYNC",
    title: "INV-10392 Draft",
    meta: "Awaiting approval",
    className: "right-[8%] bottom-[16%] md:right-[12%] md:bottom-[10%]",
    accent: "from-[#00c9a7]/18 to-transparent"
  }
];

function OrbitRing({ delay = 0, size, color, duration }) {
  return (
    <motion.div
      className="absolute left-1/2 top-1/2 rounded-full border"
      style={{
        width: size,
        height: size,
        marginLeft: -size / 2,
        marginTop: -size / 2,
        borderColor: color
      }}
      animate={{ rotate: 360 }}
      transition={{ duration, delay, repeat: Infinity, ease: "linear" }}
    />
  );
}

export default function ShowcaseHeroVisual() {
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const springX = useSpring(rotateX, { stiffness: 120, damping: 18, mass: 0.6 });
  const springY = useSpring(rotateY, { stiffness: 120, damping: 18, mass: 0.6 });
  const transform = useMotionTemplate`perspective(1600px) rotateX(${springX}deg) rotateY(${springY}deg)`;

  const nodes = useMemo(
    () => [
      { left: "50%", top: "50%", size: 16, glow: "#00c9a7" },
      { left: "24%", top: "28%", size: 10, glow: "#00c9a7" },
      { left: "75%", top: "26%", size: 10, glow: "#3d8ef5" },
      { left: "30%", top: "73%", size: 10, glow: "#f8bb4a" },
      { left: "70%", top: "72%", size: 10, glow: "#00c9a7" }
    ],
    []
  );

  const handleMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    rotateX.set(py * -12);
    rotateY.set(px * 18);
  };

  const reset = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      className="relative h-[460px] overflow-hidden rounded-[34px] border border-white/10 bg-[#07090e] md:h-[680px]"
      onMouseMove={handleMove}
      onMouseLeave={reset}
      style={{ transformStyle: "preserve-3d" }}
    >
      <div className="absolute inset-0 opacity-80">
        <DarkVeil
          hueShift={-8}
          noiseIntensity={0.03}
          scanlineIntensity={0.03}
          speed={0.55}
          scanlineFrequency={1.4}
          warpAmount={0.35}
          resolutionScale={1}
        />
      </div>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(0,201,167,0.18),transparent_18%),radial-gradient(circle_at_60%_48%,rgba(61,142,245,0.16),transparent_24%),radial-gradient(circle_at_50%_70%,rgba(248,187,74,0.08),transparent_32%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:120px_120px] opacity-35" />

      <motion.div className="absolute inset-0" style={{ transform, transformStyle: "preserve-3d" }}>
        <OrbitRing size={340} color="rgba(0,201,167,0.24)" duration={18} />
        <OrbitRing size={420} color="rgba(61,142,245,0.18)" duration={24} delay={0.5} />
        <OrbitRing size={500} color="rgba(248,187,74,0.12)" duration={30} delay={1} />

        <motion.div
          className="absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10"
          style={{
            transform: "translate3d(-50%, -50%, 120px)",
            background:
              "radial-gradient(circle at 35% 35%, rgba(240,244,255,0.85), rgba(61,142,245,0.42) 26%, rgba(0,201,167,0.34) 52%, rgba(7,9,14,0.1) 72%)",
            boxShadow: "0 0 60px rgba(0,201,167,0.32), 0 0 120px rgba(61,142,245,0.16)"
          }}
          animate={{ scale: [1, 1.05, 1], rotate: [0, 8, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        >
          <div className="absolute inset-[18%] rounded-full border border-white/15" />
          <div className="absolute inset-[30%] rounded-full border border-[#8ce9df]/35" />
        </motion.div>

        <motion.div
          className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            transform: "translate3d(-50%, -50%, 40px)",
            background: "radial-gradient(circle, rgba(0,201,167,0.1), transparent 65%)",
            filter: "blur(8px)"
          }}
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        />

        {nodes.map((node, index) => (
          <motion.div
            key={`${node.left}-${node.top}`}
            className="absolute rounded-full"
            style={{
              left: node.left,
              top: node.top,
              width: node.size,
              height: node.size,
              marginLeft: -node.size / 2,
              marginTop: -node.size / 2,
              background: node.glow,
              boxShadow: `0 0 22px ${node.glow}`,
              transform: `translate3d(0, 0, ${index === 0 ? 90 : 50}px)`
            }}
            animate={{ opacity: [0.5, 1, 0.5], scale: [1, 1.25, 1] }}
            transition={{ duration: 2.6 + index * 0.3, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}

        <svg className="absolute inset-0 h-full w-full opacity-60" viewBox="0 0 1000 800" preserveAspectRatio="none">
          <defs>
            <linearGradient id="showcaseLineA" x1="0" x2="1">
              <stop offset="0%" stopColor="rgba(0,201,167,0)" />
              <stop offset="50%" stopColor="#00c9a7" />
              <stop offset="100%" stopColor="rgba(0,201,167,0)" />
            </linearGradient>
            <linearGradient id="showcaseLineB" x1="0" x2="1">
              <stop offset="0%" stopColor="rgba(61,142,245,0)" />
              <stop offset="50%" stopColor="#3d8ef5" />
              <stop offset="100%" stopColor="rgba(61,142,245,0)" />
            </linearGradient>
          </defs>
          <path d="M500 400 L250 220" stroke="url(#showcaseLineA)" strokeWidth="1.5" fill="none" />
          <path d="M500 400 L760 210" stroke="url(#showcaseLineB)" strokeWidth="1.5" fill="none" />
          <path d="M500 400 L320 590" stroke="url(#showcaseLineA)" strokeWidth="1.5" fill="none" />
          <path d="M500 400 L710 600" stroke="url(#showcaseLineB)" strokeWidth="1.5" fill="none" />
        </svg>

        {orbitCards.map((card, index) => (
          <motion.div
            key={card.label}
            className={`absolute ${card.className} w-[170px] rounded-[24px] border border-white/12 bg-gradient-to-br ${card.accent} p-4 shadow-[0_24px_60px_rgba(0,0,0,0.35)] backdrop-blur-xl md:w-[220px]`}
            style={{ transform: `translate3d(0, 0, ${index % 2 === 0 ? 140 : 90}px)` }}
            animate={{
              y: [0, index % 2 === 0 ? -14 : 12, 0],
              rotate: [index % 2 === 0 ? -6 : 5, index % 2 === 0 ? -2 : 1, index % 2 === 0 ? -6 : 5]
            }}
            transition={{ duration: 6 + index, repeat: Infinity, ease: "easeInOut" }}
          >
            <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.28em] text-white/45">{card.label}</p>
            <p className="mt-3 text-base text-white/92 md:text-lg">{card.title}</p>
            <p className="mt-2 text-sm text-white/55">{card.meta}</p>
          </motion.div>
        ))}

        <motion.div
          className="absolute inset-x-[12%] bottom-[8%] h-20 rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0.02))] px-5 py-4 backdrop-blur-xl"
          style={{ transform: "translate3d(0, 0, 80px)" }}
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        >
          <div className="grid h-full grid-cols-3 gap-4">
            {[
              ["RFQ_QUEUE", "34 live"],
              ["AI_SIGNAL", "stable"],
              ["PIPELINE", "$12.8M"]
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col justify-between">
                <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.24em] text-white/42">{label}</span>
                <span className="text-lg text-white/90">{value}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
