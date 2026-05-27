"use client";

import { useEffect, useState } from "react";

function getTone(score) {
  if (score >= 70) return "bg-emerald-600/15 text-emerald-400 border-emerald-500/40";
  if (score >= 40) return "bg-amber-500/15 text-amber-400 border-amber-500/40";
  return "bg-red-600/15 text-red-400 border-red-500/40";
}

function firstSentence(text) {
  if (!text) return "";
  const split = text.split(/(?<=[.!?])\s+/);
  return split[0] ?? text;
}

export function DealHealthBadge({ leadId, ai }) {
  const score = ai.health.data?.score;
  const reasoning = ai.health.data?.reasoning ?? "";
  const numericScore = Number(score ?? 0);
  const normalizedScore = Math.max(0, Math.min(100, numericScore));
  const stroke = normalizedScore >= 70 ? "#10b981" : normalizedScore >= 40 ? "#f59e0b" : "#ef4444";
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference - (normalizedScore / 100) * circumference;
  const [animatedDash, setAnimatedDash] = useState(circumference);
  const insight = firstSentence(reasoning) || "Refresh to generate AI deal health insight.";
  const insightTone = normalizedScore >= 70 ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : normalizedScore >= 40 ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300";

  useEffect(() => {
    setAnimatedDash(circumference);
    const frame = requestAnimationFrame(() => {
      setAnimatedDash(dash);
    });
    return () => cancelAnimationFrame(frame);
  }, [dash, circumference, normalizedScore]);

  return (
    <div className="flex w-full flex-wrap items-center gap-3">
      <button className="btn-secondary px-2 py-1 text-xs" onClick={() => void ai.refreshHealthScore(leadId)}>Refresh</button>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        {ai.health.loading ? (
          <div className="h-11 w-11 animate-pulse rounded-full border border-[var(--border)]" />
        ) : (
          <div className={`relative flex h-12 w-12 items-center justify-center rounded-full border text-sm font-semibold ${getTone(Number(score ?? 0))}`}>
            <svg viewBox="0 0 48 48" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90">
              <circle cx="24" cy="24" r={radius} fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth="2" />
              <circle
                cx="24"
                cy="24"
                r={radius}
                fill="none"
                stroke={stroke}
                strokeWidth="2"
                strokeDasharray={circumference}
                strokeDashoffset={animatedDash}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            {Number.isInteger(score) ? score : "--"}
          </div>
        )}
        <div className={`w-full min-w-0 rounded-xl border px-3 py-2 text-xs leading-5 sm:max-w-md ${insightTone}`} title={reasoning}>
          {insight}
        </div>
      </div>
    </div>
  );
}
