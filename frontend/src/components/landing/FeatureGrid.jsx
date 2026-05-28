"use client";

import BorderGlow from "@/components/ui/BorderGlow";

const FEATURES = [
  {
    title: "Smart RFQ Inbox",
    text: "AI detects RFQs from connected inbox workflows instantly.",
    tone: "teal",
    icon: (
      <path d="M4 6.5h16M5 7l6.9 5.2a1.8 1.8 0 0 0 2.2 0L21 7M7 18.5h14a2 2 0 0 0 2-2V7.5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2Z" />
    )
  },
  {
    title: "Vendor Intelligence",
    text: "AI-analyzed supplier profiles with match scores.",
    tone: "blue",
    icon: (
      <path d="M6 19.5h12M8 19.5V7.5m8 12V7.5M10.5 10.5v2m0 3v.5m5-5.5v5M6 7.5l6-4 6 4" />
    )
  },
  {
    title: "Lead Management",
    text: "Contacts, companies, and deal threads stay aligned.",
    tone: "teal",
    icon: (
      <path d="M9.5 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.5 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM5.5 19c.7-2.6 2.7-4 6-4s5.3 1.4 6 4M16.2 15.3c1.8.3 3.1 1.3 3.8 3.1" />
    )
  },
  {
    title: "Quotation Engine",
    text: "Generate professional PDF quotes fast.",
    tone: "blue",
    icon: (
      <path d="M8 4.5h8l4 4v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Zm8 0v4h4M9.5 14h7m-7 3h5m-5-6h8" />
    )
  },
  {
    title: "Invoice Generator",
    text: "One-click invoicing from accepted quotes.",
    tone: "amber",
    icon: (
      <path d="M8 5.5h8l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2Zm8 0v4h4M9.5 13H17m-7.5 3H15M10 9.5h2" />
    )
  },
  {
    title: "AI Follow-up",
    text: "Email and WhatsApp composer with context.",
    tone: "teal",
    icon: (
      <path d="M12 5.5c4.7 0 8.5 2.9 8.5 6.5s-3.8 6.5-8.5 6.5c-.9 0-1.8-.1-2.6-.4l-3.9 1.6 1.2-3.5A6 6 0 0 1 3.5 12c0-3.6 3.8-6.5 8.5-6.5Zm-3 6h6m-6-2.5h8" />
    )
  },
  {
    title: "Deal Health Score",
    text: "Know which deals need attention.",
    tone: "amber",
    icon: (
      <path d="M5 14.5h3l2-5 3 8 2-4h4M7 6.5h10M12 3.5v6" />
    )
  },
  {
    title: "Thread Summaries",
    text: "14 emails into 4 bullets.",
    tone: "blue",
    icon: (
      <path d="M7 7.5h10M7 11.5h10M7 15.5h6M4.5 7.5h.01M4.5 11.5h.01M4.5 15.5h.01" />
    )
  },
  {
    title: "Analytics Dashboard",
    text: "Pipeline, velocity, and performance.",
    tone: "blue",
    icon: (
      <path d="M6 18.5V11m6 7.5V7m6 11.5V13M4 20.5h16" />
    )
  },
  {
    title: "Document Workflows",
    text: "Attachments, PDFs, and records in one place.",
    tone: "teal",
    icon: (
      <path d="M8 4.5h7l4 4v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Zm7 0v4h4M10 13l2 2 4-4" />
    )
  },
  {
    title: "Activity Timeline",
    text: "Every action stays visible.",
    tone: "amber",
    icon: (
      <path d="M8 6.5v12m8-9v9M4.5 9.5h7M12.5 13.5h7M6 6.5h4m4 3h4" />
    )
  },
  {
    title: "RFQ Lifecycle",
    text: "Email to invoice, fully tracked.",
    tone: "teal",
    icon: (
      <path d="M5 8.5h5l2 3 2-3h5M12 11.5v7M8.5 15l3.5 3.5L15.5 15" />
    )
  }
];

const toneClassMap = {
  teal: {
    darkChip: "border-white/10 bg-white/[0.03] text-[rgba(216,240,235,0.92)]",
    lightChip: "border-[rgba(15,174,150,0.18)] bg-[rgba(236,251,247,0.98)] text-[rgba(11,110,95,0.96)] shadow-[inset_0_1px_0_rgba(255,255,255,0.78),0_8px_18px_rgba(15,174,150,0.06)]"
  },
  blue: {
    darkChip: "border-white/10 bg-white/[0.03] text-[rgba(223,232,248,0.92)]",
    lightChip: "border-[rgba(47,111,228,0.18)] bg-[rgba(238,245,255,0.98)] text-[rgba(29,78,216,0.94)] shadow-[inset_0_1px_0_rgba(255,255,255,0.78),0_8px_18px_rgba(47,111,228,0.06)]"
  },
  amber: {
    darkChip: "border-white/10 bg-white/[0.03] text-[rgba(238,230,212,0.92)]",
    lightChip: "border-[rgba(217,145,26,0.18)] bg-[rgba(255,247,230,0.98)] text-[rgba(155,94,18,0.96)] shadow-[inset_0_1px_0_rgba(255,255,255,0.78),0_8px_18px_rgba(217,145,26,0.06)]"
  }
};

function FeatureIcon({ tone, children, isDark }) {
  return (
    <div className={`flex h-11 w-11 items-center justify-center rounded-[14px] border ${isDark ? toneClassMap[tone].darkChip : toneClassMap[tone].lightChip}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </div>
  );
}

function ConnectorOverlay() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[-84px] hidden h-[140px] xl:block">
      <div className="absolute left-1/2 top-0 h-[56px] w-[2px] -translate-x-1/2 bg-gradient-to-b from-[rgba(248,187,74,0.92)] via-[rgba(248,187,74,0.64)] to-[rgba(248,187,74,0.28)]" />
      <div className="absolute left-1/2 top-[56px] h-[18px] w-[18px] -translate-x-1/2 rounded-full border border-[rgba(248,187,74,0.35)] bg-[rgba(248,187,74,0.1)]">
        <span className="absolute inset-[5px] rounded-full bg-[var(--accent-amber)] shadow-[0_0_18px_rgba(248,187,74,0.4)]" />
      </div>
      <div className="absolute left-[12.5%] right-[12.5%] top-[74px] h-[2px] bg-gradient-to-r from-[rgba(248,187,74,0.08)] via-[rgba(248,187,74,0.5)] to-[rgba(248,187,74,0.08)]" />
      {[12.5, 37.5, 62.5, 87.5].map((left) => (
        <div
          key={left}
          className="absolute top-[74px] h-[58px] w-[2px] bg-gradient-to-b from-[rgba(248,187,74,0.5)] via-[rgba(248,187,74,0.28)] to-[rgba(255,255,255,0.06)]"
          style={{ left: `${left}%` }}
        />
      ))}
    </div>
  );
}

export default function FeatureGrid({ isDark }) {
  return (
    <section className="relative z-10 bg-[var(--bg-deep)] py-24 md:py-32">
      <div className="mx-auto max-w-3xl text-center">
        <p className="mono-label section-kicker">Feature Grid</p>
        <h2 className="mt-5 text-4xl font-light tracking-[-0.04em] text-[var(--text-strong)] md:text-6xl">
          Everything your industrial
          <br />
          sales team needs.
        </h2>
      </div>

      <div className="relative mt-24">
        <ConnectorOverlay />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {FEATURES.map((feature) => (
            <BorderGlow
              key={feature.title}
              className="rounded-[14px]"
              edgeSensitivity={22}
              glowColor="192 92 78"
              backgroundColor={isDark ? "#120F17" : "#F8FBFF"}
              borderRadius={14}
              glowRadius={34}
              glowIntensity={1.35}
              coneSpread={18}
              animated
              fillOpacity={0.72}
              colors={["#7dd3fc", "#38bdf8", "#00c9a7"]}
            >
              <div className="relative min-h-[224px] rounded-[14px] bg-transparent p-5 transition duration-300 hover:-translate-y-0.5 md:p-6">
                <div className="flex h-full flex-col">
                  <div className="flex items-start justify-between gap-4">
                    <FeatureIcon tone={feature.tone} isDark={isDark}>{feature.icon}</FeatureIcon>
                  </div>

                  <p className="mt-6 text-[1.06rem] font-medium leading-7 text-[var(--text-strong)]">
                    {feature.title}
                  </p>
                  <p className="mt-3 text-sm leading-7 text-[var(--text-soft)]">
                    {feature.text}
                  </p>

                  <div className="mt-auto pt-6">
                    <div className={`h-px w-full ${isDark ? "bg-gradient-to-r from-white/12 via-white/6 to-transparent" : "bg-gradient-to-r from-[rgba(17,24,39,0.12)] via-[rgba(17,24,39,0.05)] to-transparent"}`} />
                  </div>
                </div>
              </div>
            </BorderGlow>
          ))}
        </div>
      </div>
    </section>
  );
}
