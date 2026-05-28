"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";
import { CardGridSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useThemeMode } from "@/hooks/use-theme-mode";

const RANGE_OPTIONS = [
  { label: "All time", value: "all" },
  { label: "Last 30 days", value: "30d" },
  { label: "Last 90 days", value: "90d" },
  { label: "This month", value: "this_month" }
];

const CHART_COLORS = ["#00C9A7", "#3D8EF5", "#F8BB4A", "#FF7A7A", "#6D8BFF", "#7FE7D7", "#9CA3AF"];

function inr(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value ?? 0));
}

function pct(value) {
  return `${Number(value ?? 0).toFixed(2)}%`;
}

function normalizeSeries(list = []) {
  return Array.isArray(list)
    ? list
        .map((item) => ({
          name: String(item.key ?? "unknown"),
          value: Number(item.value ?? 0)
        }))
        .filter((item) => Number.isFinite(item.value))
    : [];
}

function normalizeSeriesByField(list = [], field = "value") {
  return Array.isArray(list)
    ? list
        .map((item) => ({
          name: String(item.key ?? "unknown"),
          value: Number(item?.[field] ?? 0)
        }))
        .filter((item) => Number.isFinite(item.value))
    : [];
}

function prettyLabel(value) {
  return String(value ?? "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function compactInr(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1
  }).format(Number(value ?? 0));
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

function overdueBucketLabel(daysPastDue) {
  if (daysPastDue <= 15) return "1-15 days";
  if (daysPastDue <= 30) return "16-30 days";
  return "31+ days";
}

function confidenceTone(label) {
  if (label === "high") return "text-[var(--success)]";
  if (label === "medium") return "text-[var(--warning)]";
  return "text-[var(--critical)]";
}

function DashboardTooltip({ active, payload, formatter = (value) => value }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0]?.payload ?? payload[0];

  return (
    <div className="rounded-[18px] border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_92%,rgba(255,255,255,0.12)_8%)] px-3 py-3 shadow-[0_18px_38px_rgba(0,0,0,0.16)] backdrop-blur-xl">
      <p className="mono-label text-[10px] text-[var(--text-dim)]">{prettyLabel(entry?.name)}</p>
      <p className="mt-2 text-sm font-semibold text-[var(--text-strong)]">{formatter(entry?.value)}</p>
    </div>
  );
}

function PaymentAnalyticsTooltip({ active, payload, amountLabel = "Amount" }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0]?.payload ?? payload[0];

  return (
    <div className="rounded-[18px] border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_92%,rgba(255,255,255,0.12)_8%)] px-3 py-3 shadow-[0_18px_38px_rgba(0,0,0,0.16)] backdrop-blur-xl">
      <p className="mono-label text-[10px] text-[var(--text-dim)]">{prettyLabel(entry?.name)}</p>
      {entry?.date ? <p className="mt-1 text-xs text-[var(--text-soft)]">{entry.date}</p> : null}
      {entry?.subtitle ? <p className="mt-1 text-xs text-[var(--text-soft)]">{entry.subtitle}</p> : null}
      <p className="mt-2 text-sm font-semibold text-[var(--text-strong)]">{amountLabel}: {inr(entry?.value)}</p>
      {entry?.count ? <p className="mt-1 text-xs text-[var(--text-soft)]">{entry.count} item{entry.count === 1 ? "" : "s"}</p> : null}
    </div>
  );
}

function MetricCard({ title, value, tone = "teal", hint }) {
  const accentClass =
    tone === "blue"
      ? "from-[rgba(61,142,245,0.22)] to-transparent text-[var(--accent-blue)]"
      : tone === "amber"
        ? "from-[rgba(248,187,74,0.22)] to-transparent text-[var(--accent-amber)]"
        : "from-[rgba(0,201,167,0.22)] to-transparent text-[var(--accent-teal)]";

  return (
    <div className="panel relative overflow-hidden p-4">
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b ${accentClass} opacity-80`} />
      <div className="relative">
        <p className="mono-label text-[10px] text-[var(--text-dim)]">{title}</p>
        <p className="mt-3 text-[1.8rem] font-light tracking-[-0.04em] text-[var(--text-strong)] break-words">{value}</p>
        {hint ? <p className="mt-2 text-xs text-[var(--text-soft)]">{hint}</p> : null}
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, legend, empty, children }) {
  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="page-kicker">{title}</p>
          <p className="mt-2 text-sm text-[var(--text-soft)]">{subtitle}</p>
        </div>
        {legend ? <div className="flex flex-wrap justify-end gap-2">{legend}</div> : null}
      </div>
      <div className="mt-5 h-80 w-full">
        {empty ? (
          <div className="flex h-full items-center justify-center rounded-[22px] border border-dashed border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_82%,transparent)] text-sm text-[var(--text-soft)]">
            No data for selected range.
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function SeriesLegend({ data }) {
  return data.map((item, index) => (
    <span
      key={`${item.name}-${index}`}
      className="inline-flex items-center gap-2 rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-soft)]"
    >
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
      />
      {prettyLabel(item.name)}
    </span>
  ));
}

function TopTable({ title, subtitle, columns, rows, emptyLabel }) {
  return (
    <div className="panel overflow-hidden p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="page-kicker">{title}</p>
          <p className="mt-2 text-sm text-[var(--text-soft)]">{subtitle}</p>
        </div>
        <span className="inline-flex rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-soft)]">
          {rows.length} items
        </span>
      </div>

      {!rows.length ? (
        <div className="mt-5 rounded-[22px] border border-dashed border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_82%,transparent)] px-4 py-8 text-sm text-[var(--text-soft)]">
          {emptyLabel}
        </div>
      ) : (
        <div className="table-shell mt-5 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="table-head">
              <tr className="text-left">
                {columns.map((column) => (
                  <th key={column.key} className="px-3 py-3 font-medium">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="table-row border-b border-[var(--glass-border)] last:border-b-0">
                  {columns.map((column) => (
                    <td key={column.key} className="px-3 py-3 align-top text-[var(--text-soft)]">
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  usePageTitle("Analytics | IndusFlow AI Sales OS");
  const { isDark } = useThemeMode();
  const [range, setRange] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(targetRange = range) {
    setLoading(true);
    setError("");
    try {
      const response = await apiJson(`/api/analytics/overview?range=${targetRange}`, {
        token: getStoredToken()
      });
      setData(response);
    } catch (err) {
      setError(err?.message ?? "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(range);
  }, [range]);

  const stageSeries = useMemo(() => normalizeSeries(data?.leads?.leads_by_stage), [data]);
  const quoteStatusSeries = useMemo(() => normalizeSeries(data?.quotations?.quotations_by_status), [data]);
  const rfqStatusSeries = useMemo(() => normalizeSeries(data?.rfqs?.rfqs_by_status), [data]);
  const healthSeries = useMemo(
    () => [
      { name: "healthy", value: Number(data?.ai_health?.healthy_deals ?? 0) },
      { name: "at_risk", value: Number(data?.ai_health?.at_risk_deals ?? 0) },
      { name: "critical", value: Number(data?.ai_health?.critical_deals ?? 0) }
    ],
    [data]
  );
  const forecastByStageSeries = useMemo(() => normalizeSeriesByField(data?.forecast?.forecast_by_stage, "weighted_value"), [data]);
  const forecastByRepSeries = useMemo(() => normalizeSeriesByField(data?.forecast?.forecast_by_rep, "weighted_value"), [data]);
  const paymentsByModeSeries = useMemo(() => normalizeSeriesByField(data?.payments?.receipts_by_mode, "amount"), [data]);
  const paymentsByMonthSeries = useMemo(
    () =>
      Array.isArray(data?.payments?.receipts_by_month)
        ? data.payments.receipts_by_month.map((item) => ({
            name: String(item.key ?? "unknown"),
            value: Number(item.amount ?? 0),
            count: Number(item.value ?? 0)
          }))
        : [],
    [data]
  );
  const recentReceiptsSeries = useMemo(
    () =>
      Array.isArray(data?.payments?.recent_receipts)
        ? data.payments.recent_receipts.map((item) => ({
            name: item.payment_number,
            value: Number(item.amount ?? 0),
            subtitle: item.company_name || item.customer_display_name || "-",
            date: formatDate(item.payment_date)
          }))
        : [],
    [data]
  );
  const overdueAgingSeries = useMemo(() => {
    if (!Array.isArray(data?.payments?.overdue_invoices)) return [];
    const now = new Date();
    const buckets = new Map([
      ["1-15 days", { name: "1-15 days", value: 0, count: 0 }],
      ["16-30 days", { name: "16-30 days", value: 0, count: 0 }],
      ["31+ days", { name: "31+ days", value: 0, count: 0 }]
    ]);
    for (const item of data.payments.overdue_invoices) {
      const due = new Date(item.due_date);
      if (Number.isNaN(due.getTime())) continue;
      const daysPastDue = Math.max(1, Math.floor((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
      const label = overdueBucketLabel(daysPastDue);
      const current = buckets.get(label);
      current.value += Number(item.outstanding_amount ?? 0);
      current.count += 1;
    }
    return Array.from(buckets.values()).filter((item) => item.count > 0 || item.value > 0);
  }, [data]);

  const totalPipeline = Number(data?.revenue?.total_pipeline_value ?? 0);
  const openPipeline = Number(data?.revenue?.open_pipeline_value ?? 0);
  const wonValue = Number(data?.revenue?.won_value ?? 0);
  const weightedForecast = Number(data?.forecast?.weighted_forecast_value ?? 0);
  const likelyCloseThisMonth = Number(data?.forecast?.likely_close_this_month_value ?? 0);
  const atRiskRevenue = Number(data?.forecast?.at_risk_revenue_value ?? 0);
  const collectedValue = Number(data?.payments?.collected_value ?? 0);
  const unappliedValue = Number(data?.payments?.unapplied_value ?? 0);
  const outstandingReceivablesValue = Number(data?.payments?.outstanding_receivables_value ?? 0);
  const overdueReceivablesValue = Number(data?.payments?.overdue_receivables_value ?? 0);
  const pipelineQuality = totalPipeline > 0 ? Math.round((wonValue / totalPipeline) * 100) : 0;
  const axisColor = isDark ? "rgba(176,194,222,0.52)" : "rgba(55,65,81,0.66)";
  const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(17,24,39,0.08)";

  return (
    <section className="space-y-5">
      <div className="panel overflow-hidden p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-3xl">
            <p className="page-kicker">Analytics Command View</p>
            <h1 className="mt-3 text-[2.35rem] font-light tracking-[-0.05em] text-[var(--text-strong)]">
              Pipeline clarity,
              <br />
              quotation velocity,
              <br />
              deal health in one surface.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--text-soft)]">
              Read the industrial sales system like a command layer: which stages are building value,
              where quotations are stalling, and which deals need action before revenue slips.
            </p>
          </div>

          <div className="flex flex-col gap-3 xl:items-end">
            <div className="inline-flex flex-wrap gap-2 rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] p-1.5">
              {RANGE_OPTIONS.map((option) => {
                const active = range === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setRange(option.value)}
                    className={`rounded-full px-4 py-2 text-[13px] transition ${
                      active
                        ? "border border-[var(--glass-border-bright)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_92%,transparent)] text-[var(--text-strong)] shadow-[0_10px_24px_rgba(8,12,22,0.08)]"
                        : "text-[var(--text-soft)] hover:text-[var(--text-strong)]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 xl:min-w-[420px]">
              <MetricCard title="Pipeline Quality" value={`${pipelineQuality}%`} tone="teal" hint="Won value vs total pipeline" />
              <MetricCard title="Lead Conversion" value={pct(data?.leads?.conversion_rate)} tone="blue" hint="Won leads over total leads" />
              <MetricCard title="RFQ Win Rate" value={pct(data?.rfqs?.rfq_win_rate)} tone="amber" hint="Closed RFQs converted" />
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="panel p-5">
          <p className="font-semibold text-[var(--critical)]">Unable to load analytics</p>
          <p className="mt-2 text-sm text-[var(--text-soft)] break-all">{error}</p>
          <button type="button" className="btn-secondary mt-4 px-4 py-2 text-sm" onClick={() => void load(range)}>
            Retry
          </button>
        </div>
      ) : null}

      {loading ? <CardGridSkeleton /> : null}

      {!loading && !error && data ? (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Total Pipeline" value={inr(totalPipeline)} hint="All active and closed deal value" />
            <MetricCard title="Open Pipeline" value={inr(openPipeline)} tone="blue" hint="Still in motion across stages" />
            <MetricCard title="Won Value" value={inr(wonValue)} tone="amber" hint="Closed into revenue" />
            <MetricCard title="Avg Deal Value" value={inr(data?.revenue?.average_deal_value)} hint="Per lead average value" />

            <MetricCard title="Total Leads" value={data?.leads?.total_leads ?? 0} hint="Tracked opportunities" />
            <MetricCard title="Open Leads" value={data?.leads?.open_leads ?? 0} tone="blue" hint="Still active in pipeline" />
            <MetricCard title="Won Leads" value={data?.leads?.won_leads ?? 0} tone="amber" hint="Successfully converted" />
            <MetricCard title="Sent Quotes" value={data?.quotations?.sent_quotations ?? 0} hint="Customer-facing quotes sent" />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Weighted Forecast" value={inr(weightedForecast)} tone="teal" hint="Probability-adjusted open pipeline" />
            <MetricCard
              title="Likely Close This Month"
              value={inr(likelyCloseThisMonth)}
              tone="blue"
              hint={`${data?.forecast?.likely_close_this_month_count ?? 0} deals likely to land this month`}
            />
            <MetricCard
              title="At-Risk Revenue"
              value={inr(atRiskRevenue)}
              tone="amber"
              hint={`${data?.forecast?.at_risk_deals_count ?? 0} deals need intervention now`}
            />
            <MetricCard
              title="Avg Confidence"
              value={`${Number(data?.forecast?.average_confidence_score ?? 0).toFixed(0)}%`}
              hint="Forecast confidence from stage, recency, follow-ups, and quotes"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Collected Value" value={inr(collectedValue)} tone="teal" hint={`${data?.payments?.total_receipts ?? 0} receipts recorded`} />
            <MetricCard title="Outstanding Receivables" value={inr(outstandingReceivablesValue)} tone="blue" hint={`${data?.payments?.outstanding_invoices_count ?? 0} invoices still open`} />
            <MetricCard title="Overdue Receivables" value={inr(overdueReceivablesValue)} tone="amber" hint={`${data?.payments?.overdue_invoices_count ?? 0} invoices overdue`} />
            <MetricCard title="Unapplied Receipts" value={inr(unappliedValue)} hint="Collections not yet fully allocated to invoices" />
          </div>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
            <ChartCard
              title="Forecast By Stage"
              subtitle="Weighted opportunity value by selling stage."
              empty={!forecastByStageSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecastByStageSeries} margin={{ top: 12, right: 12, left: -16, bottom: 12 }}>
                  <defs>
                    <linearGradient id="analyticsForecastStageBar" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#00C9A7" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#3D8EF5" stopOpacity="0.78" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis
                    dataKey="name"
                    tickFormatter={prettyLabel}
                    tick={{ fontSize: 12, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    height={42}
                  />
                  <YAxis tickFormatter={(value) => compactInr(value)} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip content={<DashboardTooltip formatter={compactInr} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsForecastStageBar)" radius={[10, 10, 3, 3]} barSize={34}>
                    <LabelList dataKey="value" position="top" formatter={(value) => compactInr(value)} className="fill-[var(--text-soft)] text-[11px]" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Forecast By Rep"
              subtitle="Weighted forecast concentration by owner."
              legend={<SeriesLegend data={forecastByRepSeries} />}
              empty={!forecastByRepSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecastByRepSeries} layout="vertical" margin={{ top: 8, right: 18, left: 24, bottom: 8 }}>
                  <defs>
                    <linearGradient id="analyticsForecastRepBar" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0%" stopColor="#F8BB4A" stopOpacity="0.9" />
                      <stop offset="100%" stopColor="#3D8EF5" stopOpacity="0.8" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid horizontal={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis type="number" tickFormatter={(value) => compactInr(value)} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 12, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                    width={108}
                  />
                  <Tooltip content={<DashboardTooltip formatter={compactInr} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsForecastRepBar)" radius={[0, 10, 10, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Receipts By Payment Mode"
              subtitle="Collection value across bank transfer, UPI, cheque, cash, and other modes."
              legend={<SeriesLegend data={paymentsByModeSeries} />}
              empty={!paymentsByModeSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentsByModeSeries} layout="vertical" margin={{ top: 8, right: 18, left: 24, bottom: 8 }}>
                  <defs>
                    <linearGradient id="analyticsPaymentModeBar" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0%" stopColor="#00C9A7" stopOpacity="0.9" />
                      <stop offset="100%" stopColor="#F8BB4A" stopOpacity="0.8" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid horizontal={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis type="number" tickFormatter={(value) => compactInr(value)} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tickFormatter={prettyLabel} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} width={110} />
                  <Tooltip content={<DashboardTooltip formatter={compactInr} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsPaymentModeBar)" radius={[0, 10, 10, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Monthly Receipt Trend"
              subtitle="Collection movement month by month with exact receipt value on hover."
              empty={!paymentsByMonthSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentsByMonthSeries} margin={{ top: 12, right: 12, left: -16, bottom: 12 }}>
                  <defs>
                    <linearGradient id="analyticsPaymentMonthBar" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#3D8EF5" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#00C9A7" stopOpacity="0.75" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} interval={0} height={42} />
                  <YAxis tickFormatter={(value) => compactInr(value)} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip content={<PaymentAnalyticsTooltip amountLabel="Collected" />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsPaymentMonthBar)" radius={[10, 10, 3, 3]} barSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Pipeline By Stage"
              subtitle="Stage build-up across the lead engine."
              legend={<SeriesLegend data={stageSeries} />}
              empty={!stageSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageSeries} margin={{ top: 12, right: 12, left: -16, bottom: 12 }}>
                  <defs>
                    <linearGradient id="analyticsStageBar" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#3D8EF5" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#00C9A7" stopOpacity="0.75" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis
                    dataKey="name"
                    tickFormatter={prettyLabel}
                    tick={{ fontSize: 12, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    height={42}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip content={<DashboardTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsStageBar)" radius={[10, 10, 3, 3]} barSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Quotation Status Mix"
              subtitle="Accepted, sent, expiring, and inactive quotation states."
              legend={<SeriesLegend data={quoteStatusSeries} />}
              empty={!quoteStatusSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={quoteStatusSeries}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={72}
                    outerRadius={112}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {quoteStatusSeries.map((entry, idx) => (
                      <Cell key={`${entry.name}-${idx}`} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<DashboardTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="RFQ Status Distribution"
              subtitle="Where inbound RFQs currently sit in the response pipeline."
              legend={<SeriesLegend data={rfqStatusSeries} />}
              empty={!rfqStatusSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rfqStatusSeries} layout="vertical" margin={{ top: 8, right: 18, left: 24, bottom: 8 }}>
                  <defs>
                    <linearGradient id="analyticsRfqBar" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0%" stopColor="#00C9A7" stopOpacity="0.88" />
                      <stop offset="100%" stopColor="#3D8EF5" stopOpacity="0.78" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid horizontal={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tickFormatter={prettyLabel}
                    tick={{ fontSize: 12, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                    width={98}
                  />
                  <Tooltip content={<DashboardTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsRfqBar)" radius={[0, 10, 10, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Deal Health Distribution"
              subtitle="How much of the pipeline is healthy, risky, or critical."
              legend={<SeriesLegend data={healthSeries} />}
              empty={!healthSeries.some((item) => item.value > 0)}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={healthSeries}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={78}
                    outerRadius={112}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {healthSeries.map((entry, idx) => (
                      <Cell key={`${entry.name}-${idx}`} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<DashboardTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
            <ChartCard
              title="Recent Receipt Pulse"
              subtitle="Latest payment entries visualized by receipt value."
              empty={!recentReceiptsSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentReceiptsSeries} margin={{ top: 14, right: 14, left: -8, bottom: 10 }}>
                  <defs>
                    <linearGradient id="analyticsRecentReceiptsBar" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#00C9A7" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#7FE7D7" stopOpacity="0.8" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis dataKey="name" tickFormatter={(value) => `#${value}`} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} interval={0} height={42} />
                  <YAxis tickFormatter={(value) => compactInr(value)} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip content={<PaymentAnalyticsTooltip amountLabel="Receipt" />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsRecentReceiptsBar)" radius={[10, 10, 3, 3]} barSize={34}>
                    <LabelList dataKey="value" position="top" formatter={(value) => compactInr(value)} className="fill-[var(--text-soft)] text-[11px]" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-4 grid gap-2">
                {recentReceiptsSeries.slice(0, 3).map((item) => (
                  <div key={item.name} className="flex items-center justify-between rounded-2xl border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] px-3 py-2 text-sm">
                    <div>
                      <p className="font-medium text-[var(--text-strong)]">#{item.name}</p>
                      <p className="text-xs text-[var(--text-soft)]">{item.subtitle} • {item.date}</p>
                    </div>
                    <p className="font-semibold text-[var(--text-strong)]">{inr(item.value)}</p>
                  </div>
                ))}
              </div>
            </ChartCard>

            <ChartCard
              title="Overdue Aging"
              subtitle="Outstanding overdue receivables grouped by aging bucket."
              empty={!overdueAgingSeries.length}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overdueAgingSeries} layout="vertical" margin={{ top: 8, right: 18, left: 18, bottom: 8 }}>
                  <defs>
                    <linearGradient id="analyticsOverdueAgingBar" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0%" stopColor="#FF7A7A" stopOpacity="0.9" />
                      <stop offset="100%" stopColor="#F8BB4A" stopOpacity="0.82" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid horizontal={false} stroke={gridColor} strokeDasharray="2 10" />
                  <XAxis type="number" tickFormatter={(value) => compactInr(value)} tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: axisColor }} axisLine={false} tickLine={false} width={90} />
                  <Tooltip content={<PaymentAnalyticsTooltip amountLabel="Overdue" />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" fill="url(#analyticsOverdueAgingBar)" radius={[0, 10, 10, 0]} barSize={24}>
                    <LabelList dataKey="count" position="right" formatter={(value) => `${value} inv`} className="fill-[var(--text-soft)] text-[11px]" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-4 grid gap-2">
                {(Array.isArray(data?.payments?.overdue_invoices) ? data.payments.overdue_invoices : []).slice(0, 3).map((row) => (
                  <div key={row.id} className="flex items-center justify-between rounded-2xl border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] px-3 py-2 text-sm">
                    <div>
                      <Link href={`/quotations/${row.id}?from=invoices`} className="font-medium text-[var(--text-strong)] hover:text-[var(--accent-teal)]">
                        #{row.quote_number}
                      </Link>
                      <p className="text-xs text-[var(--text-soft)]">{row.company_name || "-"} • due {formatDate(row.due_date)}</p>
                    </div>
                    <p className="font-semibold text-[var(--text-strong)]">{inr(row.outstanding_amount)}</p>
                  </div>
                ))}
              </div>
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
            <TopTable
              title="Likely To Close"
              subtitle="Best bets for the current month, with confidence reasoning."
              rows={data?.forecast?.top_likely_deals ?? []}
              emptyLabel="No deals currently score as likely for this month."
              columns={[
                {
                  key: "lead",
                  label: "Lead",
                  render: (row) => (
                    <div>
                      <Link href={`/leads/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                        {row.title}
                      </Link>
                      <p className="mt-1 text-xs text-[var(--text-dim)]">{row.company_name ?? "-"}</p>
                    </div>
                  )
                },
                { key: "value", label: "Value", render: (row) => inr(row.forecast_value ?? row.estimated_value) },
                {
                  key: "confidence",
                  label: "Confidence",
                  render: (row) => <span className={confidenceTone(row.confidence_label)}>{row.confidence_score}%</span>
                },
                {
                  key: "reason",
                  label: "Why",
                  render: (row) => <span className="text-xs leading-6">{row.confidence_reason || "-"}</span>
                }
              ]}
            />

            <TopTable
              title="At-Risk Revenue"
              subtitle="Opportunities slipping due to stale activity, weak health, or overdue actions."
              rows={data?.forecast?.top_at_risk_deals ?? []}
              emptyLabel="No at-risk revenue flagged for the selected range."
              columns={[
                {
                  key: "lead",
                  label: "Lead",
                  render: (row) => (
                    <div>
                      <Link href={`/leads/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                        {row.title}
                      </Link>
                      <p className="mt-1 text-xs text-[var(--text-dim)]">{row.company_name ?? "-"}</p>
                    </div>
                  )
                },
                { key: "stage", label: "Stage", render: (row) => prettyLabel(row.status) },
                { key: "value", label: "Value", render: (row) => inr(row.forecast_value ?? row.estimated_value) },
                {
                  key: "reason",
                  label: "Why",
                  render: (row) => <span className="text-xs leading-6">{row.confidence_reason || "-"}</span>
                }
              ]}
            />

            <TopTable
              title="Top Companies"
              subtitle="Highest pipeline contribution across customer accounts."
              rows={data?.top_lists?.top_companies_by_value ?? []}
              emptyLabel="No companies available for selected range."
              columns={[
                {
                  key: "company",
                  label: "Company",
                  render: (row) => (
                    <Link href={`/companies/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                      {row.company_name}
                    </Link>
                  )
                },
                { key: "pipeline", label: "Pipeline", render: (row) => <span className="text-[var(--text-strong)]">{inr(row.pipeline_value)}</span> },
                { key: "leads", label: "Leads", render: (row) => row.lead_count }
              ]}
            />

            <TopTable
              title="Forecast By Company"
              subtitle="Which customer accounts contribute the most weighted forecast."
              rows={data?.forecast?.forecast_by_company ?? []}
              emptyLabel="No company-level forecast available."
              columns={[
                {
                  key: "company",
                  label: "Company",
                  render: (row) =>
                    row.id ? (
                      <Link href={`/companies/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                        {row.key}
                      </Link>
                    ) : (
                      row.key
                    )
                },
                { key: "weighted", label: "Weighted", render: (row) => inr(row.weighted_value) },
                { key: "pipeline", label: "Pipeline", render: (row) => inr(row.value) },
                { key: "leads", label: "Leads", render: (row) => row.lead_count }
              ]}
            />

            <TopTable
              title="Risk Watch"
              subtitle="Leads with the weakest health score or most exposed value."
              rows={data?.top_lists?.top_risky_leads ?? []}
              emptyLabel="No risky leads for selected range."
              columns={[
                {
                  key: "lead",
                  label: "Lead",
                  render: (row) => (
                    <Link href={`/leads/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                      {row.title}
                    </Link>
                  )
                },
                { key: "company", label: "Company", render: (row) => row.company_name ?? "-" },
                { key: "health", label: "Health", render: (row) => <span className="text-[var(--text-strong)]">{row.health_score ?? 0}</span> },
                { key: "value", label: "Value", render: (row) => inr(row.forecast_value ?? row.estimated_value) }
              ]}
            />

            <TopTable
              title="Urgent RFQs"
              subtitle="Time-sensitive request flow requiring immediate action."
              rows={data?.top_lists?.top_urgent_rfqs ?? []}
              emptyLabel="No urgent or overdue RFQs."
              columns={[
                {
                  key: "rfq",
                  label: "RFQ",
                  render: (row) => (
                    <Link href={`/rfqs/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                      {row.rfq_number || row.title}
                    </Link>
                  )
                },
                { key: "company", label: "Company", render: (row) => row.company_name ?? "-" },
                { key: "deadline", label: "Deadline", render: (row) => row.submission_deadline ?? "-" },
                { key: "status", label: "Status", render: (row) => prettyLabel(row.status) }
              ]}
            />

            <TopTable
              title="Expiring Quotations"
              subtitle="Quotes about to age out before conversion."
              rows={data?.top_lists?.top_expiring_quotations ?? []}
              emptyLabel="No expiring quotations for selected range."
              columns={[
                {
                  key: "quote",
                  label: "Quotation",
                  render: (row) => (
                    <Link href={`/quotations/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                      {row.quote_number}
                    </Link>
                  )
                },
                { key: "company", label: "Company", render: (row) => row.company_name ?? "-" },
                { key: "valid_until", label: "Valid Until", render: (row) => row.valid_until ?? "-" },
                { key: "value", label: "Value", render: (row) => inr(row.total_amount) }
              ]}
            />

            <TopTable
              title="Confidence Board"
              subtitle="The strongest forecast opportunities with reasons and close timing."
              rows={data?.forecast?.top_confidence_deals ?? []}
              emptyLabel="No forecast opportunities available."
              columns={[
                {
                  key: "lead",
                  label: "Lead",
                  render: (row) => (
                    <Link href={`/leads/${row.id}`} className="font-medium text-[var(--accent-blue)] hover:underline">
                      {row.title}
                    </Link>
                  )
                },
                { key: "owner", label: "Rep", render: (row) => row.owner_name ?? "Unassigned" },
                { key: "close", label: "Close Date", render: (row) => formatDate(row.expected_close_date) },
                {
                  key: "confidence",
                  label: "Score",
                  render: (row) => <span className={confidenceTone(row.confidence_label)}>{row.confidence_score}%</span>
                }
              ]}
            />
          </div>
        </>
      ) : null}

      {loading ? <TableSkeleton columns={4} rows={4} /> : null}
    </section>
  );
}
