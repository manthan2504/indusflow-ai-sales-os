"use client";

import GlassCard from "@/components/ui/GlassCard";
import CardSwap, { Card } from "@/components/ui/CardSwap";

const EMAILS = [
  { subject: "Re: Quotation for MS Angle - Urgent", ago: "3 days ago" },
  { subject: "Need quote ASAP - 500m GI Pipes", ago: "1 week ago" },
  { subject: "Following up - ERW Tubes order", ago: "2 weeks ago" }
];

export default function ProblemSection({ isDark }) {
  return (
    <section className="relative py-24 md:py-32">
      <div className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
        <div>
          <p className="mono-label section-kicker">Problem</p>
          <h2 className="mt-5 text-4xl font-light leading-tight tracking-[-0.04em] text-[var(--text-strong)] md:text-6xl">
            Your RFQ inbox is a
            <br />
            revenue graveyard.
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[var(--text-soft)]">
            Emails arrive. Quotes get buried. Vendors are called manually. Deals close late, or not at all.
          </p>
        </div>

        <div className="relative min-h-[520px]">
          <div style={{ height: "520px", position: "relative" }}>
            <CardSwap
              width={380}
              height={420}
              cardDistance={32}
              verticalDistance={34}
              delay={5000}
              pauseOnHover={false}
              skewAmount={0}
              easing="smooth"
            >
              {EMAILS.map((item) => (
                <Card
                  key={item.subject}
                  customClass={`h-[250px] w-[360px] !p-0 text-left backdrop-blur-xl ${
                    isDark
                      ? "!border-white/8 !bg-[rgba(255,255,255,0.04)] shadow-[0_24px_70px_rgba(0,0,0,0.28)]"
                      : "!border-[rgba(17,24,39,0.08)] !bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(245,247,251,0.94))] shadow-[0_20px_54px_rgba(15,23,42,0.12)]"
                  }`}
                >
                  <div className="flex h-full flex-col rounded-xl">
                    <div className={`flex items-center justify-between px-5 py-4 ${isDark ? "border-b border-white/8" : "border-b border-[rgba(17,24,39,0.08)]"}`}>
                      <span className="mono-label section-kicker">UNANSWERED</span>
                      <span className="pill pill-amber shrink-0">Overdue</span>
                    </div>
                    <div className="flex flex-1 flex-col px-5 py-4">
                      <p className={`text-lg leading-7 ${isDark ? "text-[var(--text-strong)]" : "text-[#0f172a]"}`}>{item.subject}</p>
                      <div className={`mt-4 h-px w-full ${isDark ? "bg-white/8" : "bg-[rgba(17,24,39,0.08)]"}`} />
                      <p className={`mt-4 text-sm leading-7 ${isDark ? "text-[var(--text-soft)]" : "text-[rgba(55,65,81,0.86)]"}`}>
                        Customer waiting on manual quotation follow-up, vendor calls, and updated pricing confirmation.
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-6">
                        <span className="mono-label">RFQ_THREAD</span>
                        <span className={`text-sm ${isDark ? "text-[var(--text-muted-landing)]" : "text-[rgba(55,65,81,0.72)]"}`}>{item.ago}</span>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </CardSwap>
          </div>
        </div>
      </div>
    </section>
  );
}
