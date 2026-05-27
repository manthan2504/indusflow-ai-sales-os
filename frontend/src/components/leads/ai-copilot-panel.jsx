"use client";

import { useEffect, useMemo, useState } from "react";
import { AIOutputSkeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

function minutesAgo(timestamp) {
  if (!timestamp) return "";
  const diffMs = Math.max(0, Date.now() - new Date(timestamp).getTime());
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "Generated just now";
  if (mins === 1) return "Generated 1 minute ago";
  return `Generated ${mins} minutes ago`;
}

function normalizeAiText(text) {
  return String(text ?? "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([0-9])([A-Za-z])/g, "$1 $2")
    .replace(/([A-Za-z])([0-9])/g, "$1 $2")
    .replace(/([.,!?;:])([A-Za-z0-9])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function AnimatedText({ text }) {
  const words = useMemo(() => normalizeAiText(text).split(" ").filter(Boolean), [text]);
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);
    const timer = setInterval(() => {
      setVisibleCount((prev) => {
        const next = prev + 3;
        if (next >= words.length) {
          clearInterval(timer);
          return words.length;
        }
        return next;
      });
    }, 30);
    return () => clearInterval(timer);
  }, [text, words.length]);

  return (
    <p className="max-w-full whitespace-normal break-words [overflow-wrap:anywhere] text-sm leading-6 text-[var(--text-primary)]">
      {words.map((word, idx) => (
        <span key={`word-${idx}`} className={`inline transition-opacity duration-200 ${idx < visibleCount ? "opacity-100" : "opacity-0"}`}>
          {word}
          {idx < words.length - 1 ? " " : ""}
        </span>
      ))}
    </p>
  );
}

function contextItems(context) {
  const list = [];
  list.push(`${context?.notes ?? 0} notes`);
  list.push(`${context?.open_followups ?? 0} follow-ups`);
  list.push(`${context?.rfqs ?? 0} RFQs`);
  list.push(`${context?.quotations ?? 0} quotations`);
  list.push(`${context?.documents ?? 0} documents`);
  return list;
}

export function AICopilotPanel({ leadId, ai, contextSignals }) {
  const [expanded, setExpanded] = useState(false);
  const [goal, setGoal] = useState("");
  const [channel, setChannel] = useState("whatsapp");
  const [tone, setTone] = useState("professional");
  const [language, setLanguage] = useState("english");
  const [extraInstruction, setExtraInstruction] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const summaryStamp = useMemo(() => minutesAgo(ai.summary.data?.generated_at), [ai.summary.data?.generated_at]);
  const quickGoals = ["Checked the quote?", "Next step?", "PO status?", "Revised quote confirmation", "Pending RFQ reminder"];

  const staleWarning = useMemo(() => {
    const generated = ai.summary.data?.generated_at;
    if (!generated) return false;
    const ageMs = Date.now() - new Date(generated).getTime();
    if (ageMs <= 24 * 60 * 60 * 1000) return false;
    const latestTs = [contextSignals?.latestNoteAt, contextSignals?.latestFollowupAt, contextSignals?.latestQuotationAt]
      .filter(Boolean)
      .map((v) => new Date(v).getTime())
      .filter((n) => Number.isFinite(n));
    return latestTs.some((ts) => ts > new Date(generated).getTime());
  }, [ai.summary.data?.generated_at, contextSignals?.latestNoteAt, contextSignals?.latestFollowupAt, contextSignals?.latestQuotationAt]);

  return (
    <aside className="panel border-l-4 border-l-violet-500 p-4 xl:col-span-4">
      <button type="button" className="flex w-full items-center justify-between rounded-[18px] border border-[color:color-mix(in_srgb,var(--accent-blue)_22%,var(--glass-border)_78%)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_86%,rgba(61,142,245,0.08)_14%)] px-3 py-2 text-left hover:bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_76%,rgba(61,142,245,0.12)_24%)]" onClick={() => setExpanded((prev) => !prev)}>
        <span className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[12px] border border-[color:color-mix(in_srgb,var(--accent-blue)_24%,var(--glass-border)_76%)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--glass-bg-elevated)_84%,rgba(61,142,245,0.1)_16%),color-mix(in_srgb,var(--glass-bg)_92%,rgba(0,201,167,0.06)_8%))] text-[var(--accent-blue)] shadow-[0_8px_18px_color-mix(in_srgb,var(--accent-blue)_8%,transparent)]">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="5" y="5" width="5" height="5" rx="1.4" />
              <rect x="14" y="5" width="5" height="5" rx="1.4" />
              <rect x="5" y="14" width="5" height="5" rx="1.4" />
              <path d="M10 7.5h4" />
              <path d="M7.5 10v4" />
              <path d="M14 16.5h5" />
              <path d="M16.5 14v5" />
            </svg>
          </span>
          <span className="text-sm font-semibold text-[var(--text-strong)]">AI Copilot</span>
        </span>
        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-[color:color-mix(in_srgb,var(--accent-blue)_24%,var(--glass-border)_76%)] bg-[var(--surface)] text-[var(--text-secondary)] transition-transform duration-200 ${expanded ? "rotate-180" : "rotate-0"}`}>
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 7l5 6 5-6" /></svg>
        </span>
      </button>

      {!expanded ? null : (
        <div className="mt-4 space-y-5">
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium">Lead summary</h4>
              {ai.summary.data ? <button className="btn-ai-secondary px-2 py-1 text-xs" onClick={() => void ai.fetchLeadSummary(leadId, { forceRefresh: true })}>Regenerate</button> : null}
            </div>
            {staleWarning ? <p className="rounded-md border border-amber-300/60 bg-amber-100/20 px-2 py-1 text-xs text-amber-300">New activity since last summary - click Regenerate to refresh.</p> : null}
            {!ai.summary.data ? (
              <button className="btn-ai px-3 py-2 text-sm" disabled={ai.summary.loading} onClick={() => void ai.fetchLeadSummary(leadId)}>{ai.summary.loading ? "Generating summary..." : "Generate summary"}</button>
            ) : (
              <>
                <AnimatedText text={ai.summary.data.output_text} />
                <p className="text-xs text-[var(--text-secondary)]">{summaryStamp}</p>
                {ai.summary.data.quality_warning ? <p className="text-xs text-[var(--warning)]">This summary may be incomplete - regenerate or add more context.</p> : null}
                <details className="rounded-md border border-[var(--border)] p-2 text-xs">
                  <summary className="cursor-pointer text-[var(--text-secondary)]">What context was used?</summary>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {contextItems(ai.summary.data.context_used).map((item) => <span key={item}>[x] {item}</span>)}
                    {(ai.summary.data?.context_used?.completed_followups ?? 0) === 0 ? <span>[ ] No completed follow-up outcomes</span> : null}
                  </div>
                </details>
              </>
            )}
            {ai.summary.loading ? <AIOutputSkeleton /> : null}
            {ai.summary.error ? <p className="text-xs text-[var(--warning)]">Add notes or follow-ups first to generate a summary.</p> : null}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-medium">AI Message Composer</h4>
            <input className="input-ui w-full px-3 py-2 text-sm" placeholder="What do you want to ask?" value={goal} onChange={(e) => setGoal(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {quickGoals.map((item) => (
                <button key={item} className="btn-ai-secondary px-2 py-1 text-xs" onClick={() => setGoal(item)}>
                  {item}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${channel === "whatsapp" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setChannel("whatsapp")}>WhatsApp</button>
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${channel === "email" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setChannel("email")}>Email</button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${tone === "professional" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setTone("professional")}>Professional</button>
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${tone === "polite" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setTone("polite")}>Polite</button>
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${tone === "firm" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setTone("firm")}>Firm</button>
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${tone === "friendly" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setTone("friendly")}>Friendly</button>
            </div>
            <div className="flex gap-2">
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${language === "english" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setLanguage("english")}>English</button>
              <button className={`btn-ai-secondary px-2 py-1 text-xs ${language === "hinglish" ? "ring-1 ring-[var(--accent-blue)]" : ""}`} onClick={() => setLanguage("hinglish")}>Hinglish</button>
            </div>
            <input className="input-ui w-full px-3 py-2 text-sm" placeholder="Optional instruction" value={extraInstruction} onChange={(e) => setExtraInstruction(e.target.value)} />
            <button
              className="btn-ai px-3 py-2 text-sm"
              disabled={ai.composer.loading || !goal.trim()}
              onClick={async () => {
                const output = await ai.composeMessage(leadId, { goal, channel, tone, language, extraInstruction });
                if (!output) return;
                if (output.channel === "email") {
                  setEmailSubject(output.subject ?? "");
                  setEmailBody(output.body ?? "");
                } else {
                  setWaMessage(output.message ?? "");
                }
              }}
            >
              {ai.composer.loading ? "Generating..." : "Generate"}
            </button>
            {ai.composer.loading ? <AIOutputSkeleton /> : null}
            {ai.composer.error ? <p className="text-xs text-[var(--critical)]">Could not generate message right now.</p> : null}
            {ai.composer.data?.usedContext?.length ? (
              <div className="flex flex-wrap gap-2 text-xs">
                {ai.composer.data.usedContext.map((c) => <span key={c} className="rounded-full border border-[color:color-mix(in_srgb,var(--accent-blue)_18%,var(--glass-border)_82%)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,rgba(61,142,245,0.06)_12%)] px-2 py-1">{c}</span>)}
              </div>
            ) : null}
            {channel === "email" ? (
              <div className="space-y-2">
                <input className="input-ui w-full px-3 py-2 text-sm" placeholder="Subject" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
                <textarea className="input-ui min-h-36 w-full px-3 py-2 text-sm" value={emailBody} onChange={(e) => setEmailBody(e.target.value)} />
                <button className="btn-ai-secondary px-3 py-2 text-xs" onClick={async () => { await navigator.clipboard.writeText(`Subject: ${emailSubject}\n\n${emailBody}`); toast.success("Copied"); }}>Copy</button>
              </div>
            ) : (
              <div className="space-y-2">
                <textarea className="input-ui min-h-36 w-full px-3 py-2 text-sm" value={waMessage} onChange={(e) => setWaMessage(e.target.value)} />
                <button className="btn-ai-secondary px-3 py-2 text-xs" onClick={async () => { await navigator.clipboard.writeText(waMessage); toast.success("Copied"); }}>Copy</button>
              </div>
            )}
          </section>

          <section className="border-t border-[var(--border)] pt-4">
            <p className="text-xs text-[var(--text-secondary)]">Health score is shown in the lead header above.</p>
            {ai.health.data?.reasoning ? <AnimatedText text={ai.health.data.reasoning} /> : null}
          </section>
        </div>
      )}
    </aside>
  );
}
