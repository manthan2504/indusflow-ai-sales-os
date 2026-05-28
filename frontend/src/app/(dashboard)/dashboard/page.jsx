"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import GlassCard from "@/components/ui/GlassCard";
import { CardGridSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";
import { usePageTitle } from "@/hooks/use-page-title";
import { useLeads } from "@/hooks/use-leads";
import { useNotifications } from "@/hooks/use-notifications";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { useQuotations } from "@/hooks/use-quotations";
import { useRFQs } from "@/hooks/use-rfqs";
import { useFollowups } from "@/hooks/use-followups";
import { useThemeMode } from "@/hooks/use-theme-mode";

function inr(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function getGreetingLabel() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatShortDate(value) {
  if (!value) return "No date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function formatQueueTone(tone, isDark) {
  const normalized = String(tone || "").toLowerCase();
  if (normalized.includes("overdue")) {
    return isDark
      ? "border-[rgba(248,187,74,0.24)] bg-[rgba(248,187,74,0.12)] text-[var(--accent-amber)]"
      : "border-[rgba(217,145,26,0.24)] bg-[rgba(217,145,26,0.14)] text-[rgba(133,77,14,0.96)]";
  }
  if (normalized.includes("urgent") || normalized.includes("high")) {
    return isDark
      ? "border-[rgba(255,125,125,0.24)] bg-[rgba(255,125,125,0.12)] text-[rgba(255,186,186,0.96)]"
      : "border-[rgba(220,38,38,0.18)] bg-[rgba(220,38,38,0.1)] text-[rgba(153,27,27,0.96)]";
  }
  if (normalized.includes("today") || normalized.includes("expiring")) {
    return isDark
      ? "border-[rgba(61,142,245,0.22)] bg-[rgba(61,142,245,0.12)] text-[rgba(205,230,255,0.96)]"
      : "border-[rgba(47,111,228,0.18)] bg-[rgba(47,111,228,0.1)] text-[rgba(29,78,216,0.96)]";
  }
  if (normalized.includes("stale")) {
    return isDark
      ? "border-white/10 bg-white/[0.04] text-[var(--text-soft)]"
      : "border-[rgba(55,65,81,0.14)] bg-[rgba(55,65,81,0.06)] text-[rgba(31,41,55,0.86)]";
  }
  return isDark
    ? "border-white/10 bg-white/[0.04] text-[var(--text-soft)]"
    : "border-[rgba(17,24,39,0.1)] bg-[rgba(17,24,39,0.04)] text-[rgba(31,41,55,0.8)]";
}

function KpiCard({ label, value, detail, href, tone = "teal" }) {
  const toneMap = {
    teal: "from-[rgba(0,201,167,0.22)] via-[rgba(0,201,167,0.06)] to-transparent",
    blue: "from-[rgba(61,142,245,0.22)] via-[rgba(61,142,245,0.06)] to-transparent",
    amber: "from-[rgba(248,187,74,0.22)] via-[rgba(248,187,74,0.06)] to-transparent"
  };

  const body = (
    <GlassCard
      hover
      className="relative min-h-[144px] border-white/8 bg-[rgba(255,255,255,0.04)]"
      elevated
      radius="lg"
    >
      <div className={`absolute inset-x-6 top-0 h-px bg-gradient-to-r ${toneMap[tone] ?? toneMap.teal}`} />
      <p className="mono-label">{label}</p>
      <p className="mt-5 text-3xl font-light tracking-[-0.04em] text-[var(--text-strong)]">{value}</p>
      {detail ? <p className="mt-2 text-sm text-[var(--text-soft)]">{detail}</p> : null}
    </GlassCard>
  );

  if (href) {
    return <Link href={href}>{body}</Link>;
  }

  return body;
}

function SectionHeader({ kicker, title, actionHref, actionLabel }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        {kicker ? <p className="mono-label section-kicker">{kicker}</p> : null}
        <h2 className="mt-3 text-[1.4rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">{title}</h2>
      </div>
      {actionHref && actionLabel ? (
        <Link href={actionHref} className="text-sm font-medium text-[var(--accent-teal)] transition hover:text-[var(--text-strong)]">
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export default function DashboardPage() {
  usePageTitle("Dashboard | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const { isDark } = useThemeMode();
  const { items: leads } = useLeads({ limit: 300 });
  const rfqApi = useRFQs();
  const quoteApi = useQuotations();
  const followupApi = useFollowups();
  const { unread_count, notifications, fetchAll } = useNotifications();
  const [rfqs, setRfqs] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [followups, setFollowups] = useState([]);
  const [dismissedChecklist, setDismissedChecklist] = useState(false);
  const [dataUnavailable, setDataUnavailable] = useState(false);

  const loadDashboardData = useCallback(async () => {
    const [rfqResult, quoteResult, followupResult, notificationsResult] = await Promise.allSettled([
      rfqApi.fetchGlobal({}),
      quoteApi.fetchGlobal({}),
      followupApi.fetchGlobal({ assigned_to: "me" }),
      fetchAll()
    ]);

    const nextRfqs = rfqResult.status === "fulfilled" ? rfqResult.value ?? [] : [];
    const nextQuotes = quoteResult.status === "fulfilled" ? quoteResult.value ?? [] : [];
    const nextFollowups = followupResult.status === "fulfilled" ? followupResult.value ?? [] : [];

    setRfqs(nextRfqs);
    setQuotes(nextQuotes);
    setFollowups(nextFollowups);
    setDataUnavailable(
      rfqResult.status === "rejected" ||
        quoteResult.status === "rejected" ||
        followupResult.status === "rejected" ||
        notificationsResult.status === "rejected"
    );
  }, [fetchAll, followupApi.fetchGlobal, quoteApi.fetchGlobal, rfqApi.fetchGlobal]);

  useEffect(() => {
    void loadDashboardData().catch(() => {});
  }, [loadDashboardData]);

  useRefreshOnReturn(() => loadDashboardData(), { throttleMs: 5000 });

  const greeting = useMemo(() => getGreetingLabel(), []);
  const firstName = useMemo(() => {
    const fullName = String(user?.fullName ?? user?.full_name ?? user?.name ?? "").trim();
    if (!fullName) return "there";
    return fullName.split(/\s+/).filter(Boolean)[0];
  }, [user?.fullName, user?.full_name, user?.name]);

  const pendingRfqs = useMemo(
    () => rfqs.filter((item) => ["received", "under_review"].includes(item.status)),
    [rfqs]
  );

  const deadlinesThisWeek = useMemo(() => {
    const now = new Date(new Date().toDateString());
    const week = new Date(now);
    week.setDate(now.getDate() + 7);
    return rfqs
      .filter(
        (item) =>
          item.submission_deadline &&
          new Date(item.submission_deadline) >= now &&
          new Date(item.submission_deadline) <= week
      )
      .sort((a, b) => String(a.submission_deadline).localeCompare(String(b.submission_deadline)));
  }, [rfqs]);

  const expiringQuotes = useMemo(() => {
    const now = new Date(new Date().toDateString());
    const week = new Date(now);
    week.setDate(now.getDate() + 7);
    return quotes
      .filter(
        (item) =>
          item.status === "sent" &&
          item.valid_until &&
          new Date(item.valid_until) >= now &&
          new Date(item.valid_until) <= week
      )
      .sort((a, b) => String(a.valid_until).localeCompare(String(b.valid_until)));
  }, [quotes]);

  const quotationByRfqId = useMemo(() => {
    const map = new Map();
    quotes.forEach((quote) => {
      if (quote.rfq_id && !map.has(quote.rfq_id)) {
        map.set(quote.rfq_id, quote);
      }
    });
    return map;
  }, [quotes]);

  const sentThisMonth = useMemo(() => {
    const now = new Date();
    const list = quotes.filter(
      (item) =>
        item.sent_at &&
        new Date(item.sent_at).getMonth() === now.getMonth() &&
        new Date(item.sent_at).getFullYear() === now.getFullYear()
    );

    return {
      count: list.length,
      total: list.reduce((sum, item) => sum + Number(item.total_amount || 0), 0)
    };
  }, [quotes]);

  const workQueue = useMemo(() => {
    const today = new Date(new Date().toDateString());
    const todayIso = today.toISOString().slice(0, 10);
    const staleCutoff = new Date(today);
    staleCutoff.setDate(today.getDate() - 14);

    const overdueFollowups = followups
      .filter((item) => item.effective_status === "overdue")
      .slice(0, 4)
      .map((item) => ({
        key: `followup-overdue-${item.id}`,
        label: item.title,
        context: item.lead_title ?? "Follow-up",
        href: `/leads/${item.lead_id}?tab=followups`,
        tone: "Overdue"
      }));

    const todayFollowups = followups
      .filter((item) => item.status === "pending" && item.due_date === todayIso)
      .slice(0, 4)
      .map((item) => ({
        key: `followup-today-${item.id}`,
        label: item.title,
        context: item.lead_title ?? "Follow-up",
        href: `/leads/${item.lead_id}?tab=followups`,
        tone: "Today"
      }));

    const urgentRfqs = rfqs
      .filter((item) => item.deadline_urgency)
      .slice(0, 4)
      .map((item) => ({
        key: `rfq-${item.id}`,
        label: item.title,
        context: item.company_name ?? "RFQ",
        href: `/rfqs/${item.id}`,
        tone: item.deadline_urgency
      }));

    const quoteItems = expiringQuotes.slice(0, 4).map((item) => ({
      key: `quote-${item.id}`,
      label: item.quote_number,
      context: item.company_name ?? "Quotation",
      href: `/quotations/${item.id}`,
      tone: "Expiring"
    }));

    const staleLeadItems = leads
      .filter(
        (item) =>
          !["won", "lost"].includes(item.status) &&
          (!item.last_activity_at || new Date(item.last_activity_at) < staleCutoff)
      )
      .slice(0, 4)
      .map((item) => ({
        key: `lead-${item.id}`,
        label: item.title,
        context: item.company_name ?? "Lead",
        href: `/leads/${item.id}`,
        tone: "Stale"
      }));

    return [...overdueFollowups, ...todayFollowups, ...urgentRfqs, ...quoteItems, ...staleLeadItems].slice(0, 10);
  }, [expiringQuotes, followups, leads, rfqs]);

  const hasUrgent = useMemo(() => notifications.some((item) => item.priority === "urgent"), [notifications]);

  const checklistSteps = useMemo(() => {
    const noteCount = leads.reduce((acc, item) => acc + Number(item.notes_count ?? 0), 0);
    const followupCount = leads.reduce((acc, item) => acc + Number(item.followups_count ?? 0), 0);
    const aiSummaryCount = leads.reduce((acc, item) => acc + Number(item.ai_summary_count ?? 0), 0);

    return [
      { key: "company", label: "Add your first company", done: leads.some((item) => Boolean(item.company_id)), href: "/companies" },
      { key: "lead", label: "Add your first lead", done: leads.length > 0, href: "/leads" },
      { key: "note", label: "Log a note on a lead", done: noteCount > 0, href: "/leads" },
      { key: "followup", label: "Schedule a follow-up", done: followupCount > 0, href: "/followups" },
      { key: "summary", label: "Generate an AI lead summary", done: aiSummaryCount > 0, href: "/leads" }
    ];
  }, [leads]);

  const completedSteps = checklistSteps.filter((step) => step.done).length;

  const reminderPreview = useMemo(
    () => notifications.slice(0, 4).map((item, index) => ({
      key: item.id ?? `notification-${index}`,
      title: item.title ?? item.message ?? "Reminder",
      priority: item.priority ?? "normal"
    })),
    [notifications]
  );

  useEffect(() => {
    if (!user?.id) return;
    setDismissedChecklist(window.localStorage.getItem(`encon_checklist_dismissed_${user.id}`) === "1");
  }, [user?.id]);

  const openLeads = leads.filter((item) => !["won", "lost"].includes(item.status)).length;
  const softPanelClassName = isDark
    ? "border-white/8 bg-[rgba(255,255,255,0.04)]"
    : "border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.88),rgba(248,242,233,0.78))] shadow-[0_12px_40px_rgba(15,23,42,0.06)]";
  const subtleCardClassName = isDark
    ? "border-white/8 bg-white/[0.03]"
    : "border-[rgba(17,24,39,0.07)] bg-white/72 shadow-[inset_0_1px_0_rgba(255,255,255,0.82)]";
  const actionButtonClassName = isDark
    ? "rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[var(--text-strong)] transition hover:border-white/16"
    : "rounded-full border border-[rgba(17,24,39,0.08)] bg-white/76 px-3 py-2 text-xs font-medium text-[var(--text-strong)] transition hover:border-[rgba(17,24,39,0.14)]";
  const heroPanelClassName = isDark
    ? "border-white/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(255,255,255,0.03))]"
    : "border-[rgba(17,24,39,0.08)] bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(246,240,231,0.78))] shadow-[0_20px_60px_rgba(15,23,42,0.08)]";
  const heroGlowClassName = isDark
    ? "bg-[radial-gradient(circle_at_50%_35%,rgba(61,142,245,0.16),transparent_58%)]"
    : "bg-[radial-gradient(circle_at_50%_35%,rgba(47,111,228,0.14),transparent_58%)]";

  return (
    <section className="space-y-6">
      {dataUnavailable ? (
        <GlassCard elevated className="border-[rgba(248,187,74,0.22)] bg-[rgba(248,187,74,0.08)] text-[var(--accent-amber)]">
          <p className="text-sm">
            Some dashboard sections are temporarily unavailable. IndusFlow is showing whatever data could be loaded right now.
          </p>
        </GlassCard>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <GlassCard elevated radius="xl" className={`relative overflow-hidden ${heroPanelClassName}`}>
          <div className={`absolute inset-y-0 right-0 w-[38%] ${heroGlowClassName}`} />
          <div className="absolute left-0 top-0 h-px w-full bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.24)] to-transparent" />
          <div className="relative flex h-full flex-col justify-between gap-8">
            <div>
              <p className="mono-label section-kicker">Command View</p>
              <h1 className="mt-5 text-[2.35rem] font-light leading-[1.02] tracking-[-0.05em] text-[var(--text-strong)] md:text-[3.4rem]">
                {greeting},{" "}
                <span className="text-gradient-encon font-[family-name:var(--font-accent)] font-semibold tracking-[-0.03em]">
                  {firstName}
                </span>
                .
                <br />
                Your command layer is live.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-[var(--text-soft)] md:text-lg">
                IndusFlow has surfaced the deals, follow-ups, quotations, and reminders that deserve attention now. Start from the queue and move the day with calm control.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["Pending RFQs", `${pendingRfqs.length}`],
                ["Open Leads", `${openLeads}`],
                ["Reminder Center", `${unread_count}`]
              ].map(([label, value]) => (
                <div key={label} className={`rounded-[18px] border px-4 py-4 ${subtleCardClassName}`}>
                  <p className="mono-label">{label}</p>
                  <p className="mt-3 text-2xl font-light text-[var(--text-strong)]">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>

        {!dismissedChecklist && completedSteps < 5 ? (
          <GlassCard elevated radius="xl" className={softPanelClassName}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="mono-label section-kicker">Activation</p>
                <h2 className="mt-4 text-[1.5rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">
                  Get started with IndusFlow
                </h2>
                <p className="mt-2 text-sm text-[var(--text-soft)]">{completedSteps} of 5 steps completed</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDismissedChecklist(true);
                  if (user?.id) {
                    window.localStorage.setItem(`encon_checklist_dismissed_${user.id}`, "1");
                  }
                }}
                className="rounded-full border border-white/10 px-2.5 py-1 text-sm text-[var(--text-soft)] transition hover:text-[var(--text-strong)]"
              >
                x
              </button>
            </div>

            <div className="mt-5 h-2 rounded-full bg-white/6">
              <div
                className="h-2 rounded-full bg-[linear-gradient(90deg,var(--accent-teal),var(--accent-blue))]"
                style={{ width: `${(completedSteps / 5) * 100}%` }}
              />
            </div>

            <div className="mt-5 space-y-2.5">
              {checklistSteps.map((step) => (
                <Link
                  key={step.key}
                  href={step.href}
                  className={`flex items-center gap-3 rounded-[14px] border px-4 py-3 text-sm text-[var(--text-soft)] transition hover:text-[var(--text-strong)] ${
                    isDark ? "border-white/8 bg-white/[0.03] hover:border-white/14" : "border-[rgba(17,24,39,0.07)] bg-white/72 hover:border-[rgba(17,24,39,0.12)]"
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                      step.done
                        ? "bg-[rgba(0,201,167,0.16)] text-[var(--accent-teal)]"
                        : "bg-white/[0.06] text-[var(--text-soft)]"
                    }`}
                  >
                    {step.done ? "✓" : "○"}
                  </span>
                  <span>{step.label}</span>
                </Link>
              ))}
            </div>
          </GlassCard>
        ) : (
          <GlassCard elevated radius="xl" className={softPanelClassName}>
            <p className="mono-label section-kicker">System Status</p>
            <h2 className="mt-4 text-[1.5rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">Workspace readiness</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--text-soft)]">
              {completedSteps === 5
                ? "Your workspace is fully initialized. Companies, leads, follow-ups, and AI summaries are already in motion."
                : "Core activity has started. Continue moving live records to unlock the full IndusFlow operating flow."}
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className={`rounded-[18px] border px-4 py-4 ${subtleCardClassName}`}>
                <p className="mono-label">Checklist Progress</p>
                <p className="mt-3 text-2xl font-light text-[var(--text-strong)]">{completedSteps}/5</p>
              </div>
              <div className={`rounded-[18px] border px-4 py-4 ${subtleCardClassName}`}>
                <p className="mono-label">AI Summaries</p>
                <p className="mt-3 text-2xl font-light text-[var(--text-strong)]">
                  {leads.reduce((acc, item) => acc + Number(item.ai_summary_count ?? 0), 0)}
                </p>
              </div>
            </div>
          </GlassCard>
        )}
      </div>

      {!leads.length && !rfqs.length && !quotes.length ? <CardGridSkeleton /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <KpiCard label="Pending RFQs" value={pendingRfqs.length} href="/rfqs?status=pending" tone="teal" />
        <KpiCard label="Quotes Sent This Month" value={sentThisMonth.count} detail={inr(sentThisMonth.total)} tone="blue" />
        <KpiCard label="Open Leads" value={openLeads} tone="teal" />
        <KpiCard label="Total Leads" value={leads.length} tone="blue" />
        <KpiCard
          label="Reminder Center"
          value={unread_count === 0 ? "0" : unread_count}
          detail={unread_count === 0 ? "All caught up" : hasUrgent ? "Urgent items live" : "Action pending"}
          href="/notifications"
          tone={hasUrgent ? "amber" : "teal"}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <GlassCard elevated radius="xl" className={softPanelClassName}>
          <SectionHeader kicker="Work Queue" title="Today's Work Queue" actionHref="/followups" actionLabel="Open follow-ups" />
          <div className="mt-5 space-y-3">
            {workQueue.length ? (
              workQueue.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`group flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-4 transition ${
                    isDark
                      ? "border-white/8 bg-white/[0.03] hover:border-white/14 hover:bg-white/[0.045]"
                      : "border-[rgba(17,24,39,0.07)] bg-white/72 hover:border-[rgba(17,24,39,0.12)] hover:bg-white/84"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium text-[var(--text-strong)]">{item.label}</p>
                    <p className="mt-1 text-sm text-[var(--text-soft)]">{item.context}</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-medium ${formatQueueTone(item.tone, isDark)}`}>
                    {item.tone}
                  </span>
                </Link>
              ))
            ) : (
              <p className={`rounded-[16px] border px-4 py-5 text-sm text-[var(--text-soft)] ${subtleCardClassName}`}>
                No urgent work items for today.
              </p>
            )}
          </div>
        </GlassCard>

        <div className="grid gap-6">
          <GlassCard elevated radius="xl" className={softPanelClassName}>
            <SectionHeader kicker="Reminders" title="Reminder Center" actionHref="/notifications" actionLabel="View all" />
            <div className="mt-5 space-y-3">
              {reminderPreview.length ? (
                reminderPreview.map((item) => (
                  <div key={item.key} className={`rounded-[16px] border px-4 py-3 ${subtleCardClassName}`}>
                    <p className="text-sm font-medium text-[var(--text-strong)]">{item.title}</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[var(--text-dim)]">{item.priority}</p>
                  </div>
                ))
              ) : (
                <p className={`rounded-[16px] border px-4 py-5 text-sm text-[var(--text-soft)] ${subtleCardClassName}`}>
                  No active reminders right now.
                </p>
              )}
            </div>
          </GlassCard>

          <GlassCard elevated radius="xl" className={softPanelClassName}>
            <SectionHeader kicker="Signal" title="Deadline Snapshot" />
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <div className={`rounded-[16px] border px-4 py-4 ${subtleCardClassName}`}>
                <p className="mono-label">RFQ Deadlines</p>
                <p className="mt-3 text-2xl font-light text-[var(--text-strong)]">{deadlinesThisWeek.length}</p>
                <p className="mt-1 text-sm text-[var(--text-soft)]">Due in the next 7 days</p>
              </div>
              <div className={`rounded-[16px] border px-4 py-4 ${subtleCardClassName}`}>
                <p className="mono-label">Expiring Quotations</p>
                <p className="mt-3 text-2xl font-light text-[var(--text-strong)]">{expiringQuotes.length}</p>
                <p className="mt-1 text-sm text-[var(--text-soft)]">Customer response window active</p>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <GlassCard elevated radius="xl" className={softPanelClassName}>
          <SectionHeader kicker="Deadlines" title="Deadlines This Week" />
          <div className="mt-5 space-y-3">
            {deadlinesThisWeek.length ? (
              deadlinesThisWeek.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-[16px] border px-4 py-4 ${subtleCardClassName}`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-strong)]">{item.title}</p>
                    <p className="mt-1 text-sm text-[var(--text-soft)]">Due {formatShortDate(item.submission_deadline)}</p>
                  </div>
                  {Number(item.quotation_count || 0) > 0 ? (
                    quotationByRfqId.get(item.id)?.id ? (
                      <Link
                        href={`/quotations/${quotationByRfqId.get(item.id).id}`}
                        className={actionButtonClassName}
                      >
                        View quotation
                      </Link>
                    ) : (
                      <Link
                        href={`/rfqs/${item.id}`}
                        className={actionButtonClassName}
                      >
                        View RFQ
                      </Link>
                    )
                  ) : (
                    <Link
                      href={`/quotations/new?rfq_id=${item.id}`}
                      className="rounded-full border border-[rgba(0,201,167,0.24)] bg-[rgba(0,201,167,0.1)] px-3 py-2 text-xs font-medium text-[var(--accent-teal)] transition hover:border-[rgba(0,201,167,0.34)]"
                    >
                      Create quotation
                    </Link>
                  )}
                </div>
              ))
            ) : (
              <p className={`rounded-[16px] border px-4 py-5 text-sm text-[var(--text-soft)] ${subtleCardClassName}`}>
                No RFQ deadlines in the next 7 days.
              </p>
            )}
          </div>
        </GlassCard>

        <GlassCard elevated radius="xl" className={softPanelClassName}>
          <SectionHeader kicker="Quotes" title="Expiring Quotations" />
          <div className="mt-5 space-y-3">
            {expiringQuotes.length ? (
              expiringQuotes.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-[16px] border px-4 py-4 ${subtleCardClassName}`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-strong)]">{item.quote_number}</p>
                    <p className="mt-1 text-sm text-[var(--text-soft)]">
                      {item.company_name ?? "Quotation"} · Valid till {formatShortDate(item.valid_until)}
                    </p>
                  </div>
                  <Link
                    href={`/leads/${item.lead_id}?tab=followups`}
                    className={actionButtonClassName}
                  >
                    Follow up
                  </Link>
                </div>
              ))
            ) : (
              <p className={`rounded-[16px] border px-4 py-5 text-sm text-[var(--text-soft)] ${subtleCardClassName}`}>
                No quotations expiring in the next 7 days.
              </p>
            )}
          </div>
        </GlassCard>
      </div>
    </section>
  );
}
