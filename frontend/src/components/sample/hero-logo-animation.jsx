"use client";

import React from "react";
import { motion } from "framer-motion";
import { Orbitron } from "next/font/google";

const orbitron = Orbitron({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const polarToCartesian = (cx, cy, r, angleDeg) => {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
};

const describeArc = (cx, cy, r, startAngle, endAngle) => {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
};

export const MovingLogo = ({ size = 192 }) => {
  const brandWords = ["TRUSTED", "ENGINEERED", "DELIVERED"];
  const wordArcSpan = {
    TRUSTED: 74,
    ENGINEERED: 102,
    DELIVERED: 90,
  };

  const orbitDuration = 20;
  const logoSize = size;
  const radius = logoSize / 2 + 10;
  const ringSize = radius * 2 + 80;
  const centerPoint = ringSize / 2;
  const particles = Array.from({ length: 14 }, (_, index) => ({
    id: index,
    angle: (index * 360) / 14,
    distance: 150 + (index % 4) * 22,
    size: 2 + (index % 3),
    duration: 5 + (index % 5),
  }));

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: `${ringSize}px`, height: `${ringSize}px` }}
    >
        <motion.div
          animate={{ scale: [1, 1.06, 1], opacity: [0.2, 0.4, 0.2] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute w-[280px] h-[280px] rounded-full bg-orange-500/20 blur-3xl"
        />
        <motion.div
          animate={{ scale: [1, 1.08], opacity: [0.35, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeOut" }}
          className="absolute w-[248px] h-[248px] rounded-full border border-orange-300/30"
        />

        {particles.map((particle) => (
          <motion.div
            key={particle.id}
            className="absolute rounded-full bg-orange-300/80"
            style={{
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              transform: `rotate(${particle.angle}deg) translateY(-${particle.distance}px)`,
            }}
            animate={{ opacity: [0.2, 1, 0.2], scale: [1, 1.8, 1] }}
            transition={{ duration: particle.duration, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}

        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
          className="absolute z-20 flex items-center justify-center"
          style={{ width: `${logoSize}px`, height: `${logoSize}px` }}
        >
          <img
            src="/brand-logo.png"
            alt="Brand Identity"
            className="w-full h-full object-contain drop-shadow-[0_0_30px_rgba(211,84,0,0.2)]"
          />
        </motion.div>

        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: orbitDuration, repeat: Infinity, ease: "linear" }}
          className="absolute inset-0 z-30 flex items-center justify-center"
        >
          <svg
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="w-full h-full overflow-visible"
            aria-label="Circular Brand Words"
          >
            <defs>
              {brandWords.map((word, index) => {
                const midAngle = -90 + index * (360 / brandWords.length);
                const span = wordArcSpan[word];
                const startAngle = midAngle - span / 2;
                const endAngle = midAngle + span / 2;
                return (
                  <path
                    key={`${word}-path`}
                    id={`word-arc-${index}`}
                    d={describeArc(centerPoint, centerPoint, radius, startAngle, endAngle)}
                    fill="none"
                  />
                );
              })}
            </defs>

            {brandWords.map((word, index) => (
              <text
                key={word}
                className={`${orbitron.className} fill-white/90 text-[18px] font-extrabold uppercase tracking-[4px]`}
                style={{ filter: "drop-shadow(0 0 16px rgba(251,146,60,0.5))" }}
              >
                <textPath href={`#word-arc-${index}`} startOffset="50%" textAnchor="middle">
                  {word}
                </textPath>
              </text>
            ))}
          </svg>
        </motion.div>
    </div>
  );
};

const BrandHero = () => {
  return (
    <div className="relative flex h-screen w-full items-center justify-center overflow-hidden bg-[#030712]">
      <div className="absolute inset-0">
        <div className="absolute top-1/2 left-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-600/5 blur-[140px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(255,115,0,0.13),transparent_40%),radial-gradient(circle_at_20%_80%,rgba(56,189,248,0.08),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(251,146,60,0.08),transparent_30%)]" />
        <div className="absolute inset-0 opacity-35 [background-image:linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:34px_34px]" />
        <motion.div
          animate={{ opacity: [0.15, 0.3, 0.15] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 bg-[repeating-linear-gradient(180deg,transparent,transparent_24px,rgba(251,146,60,0.07)_25px)]"
        />
      </div>
      <div className="relative z-10">
        <MovingLogo />
      </div>
    </div>
  );
};

export default BrandHero;
