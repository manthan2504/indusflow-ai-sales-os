"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useThemeMode } from "@/hooks/use-theme-mode";

function formatWhen(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function clip(text, max = 46) {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!value) return "";
  return value.length > max ? `${value.slice(0, max).trim()}...` : value;
}

function GraphIcon({ type }) {
  const common = {
    className: "h-4 w-4",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  };

  switch (type) {
    case "lead":
      return <svg {...common}><path d="M6 18h12" /><path d="M8 18V8l4-3 4 3v10" /><path d="M10 12h4" /></svg>;
    case "note":
      return <svg {...common}><path d="M8 4h8l4 4v12H8z" /><path d="M16 4v4h4" /><path d="M11 13h6" /><path d="M11 17h4" /></svg>;
    case "followup":
      return <svg {...common}><path d="M12 6v6l4 2" /><circle cx="12" cy="12" r="8" /></svg>;
    case "rfq":
      return <svg {...common}><path d="M8 4h8l4 4v12H8z" /><path d="M16 4v4h4" /><path d="M11 12h6" /><path d="M11 16h6" /></svg>;
    case "quotation":
      return <svg {...common}><path d="M7 5h10l2 3-2 11H7L5 8z" /><path d="M9 11h6" /><path d="M9 15h4" /></svg>;
    case "invoice":
      return <svg {...common}><path d="M8 4h8l4 4v12H8z" /><path d="M16 4v4h4" /><path d="M10 13h6" /><path d="M10 17h8" /><path d="M10 9h3" /></svg>;
    default:
      return <svg {...common}><circle cx="12" cy="12" r="8" /></svg>;
  }
}

function ExpandIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 4h5v5" />
      <path d="M14 10l6-6" />
      <path d="M9 20H4v-5" />
      <path d="M10 14l-6 6" />
    </svg>
  );
}

function CloseIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

function ZoomInIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35" />
      <path d="M11 8v6" />
      <path d="M8 11h6" />
    </svg>
  );
}

function ZoomOutIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35" />
      <path d="M8 11h6" />
    </svg>
  );
}

function ResetZoomIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function buildRecords({ lead, notes, followups, rfqs, timeline }) {
  const records = [];

  notes.forEach((note, index) => {
    records.push({
      id: `note-${note.id ?? index}`,
      type: "note",
      kicker: index === 0 ? "LATEST NOTE" : `NOTE ${index + 1}`,
      title: clip(note.body || note.title || "Note", 40) || "Note",
      metaLabel: "created",
      meta: formatWhen(note.created_at),
      href: `/leads/${lead.id}?tab=notes`
    });
  });

  followups.forEach((followup, index) => {
    records.push({
      id: `followup-${followup.id ?? index}`,
      type: "followup",
      kicker: index === 0 ? "LATEST FOLLOW-UP" : `FOLLOW-UP ${index + 1}`,
      title: clip(followup.title || "Follow-up", 40) || "Follow-up",
      metaLabel: followup.due_date ? "due" : "updated",
      meta: formatWhen(followup.due_date || followup.updated_at || followup.created_at),
      href: `/leads/${lead.id}?tab=followups`
    });
  });

  rfqs.forEach((rfq, index) => {
    records.push({
      id: `rfq-${rfq.id ?? index}`,
      type: "rfq",
      kicker: index === 0 ? "LATEST RFQ" : `RFQ ${index + 1}`,
      title: clip(rfq.title || rfq.rfq_number || "RFQ", 40) || "RFQ",
      metaLabel: "created",
      meta: formatWhen(rfq.received_date || rfq.created_at || rfq.updated_at),
      href: `/rfqs/${rfq.id}`
    });
  });

  timeline
    .filter((item) => item.event_type === "quotation")
    .forEach((item, index) => {
      records.push({
        id: `quotation-${item.entity_id ?? index}`,
        type: "quotation",
        kicker: index === 0 ? "LATEST QUOTATION" : `QUOTATION ${index + 1}`,
        title: clip(item.title || "Quotation", 40) || "Quotation",
        metaLabel: "created",
        meta: formatWhen(item.event_at),
        href: `/quotations/${item.entity_id}`
      });
    });

  timeline
    .filter((item) => {
      const title = String(item.title ?? "").toLowerCase();
      const subtitle = String(item.subtitle ?? "").toLowerCase();
      return title.includes("invoice") || subtitle.includes("invoice");
    })
    .forEach((item, index) => {
      records.push({
        id: `invoice-${item.entity_id ?? index}`,
        type: "invoice",
        kicker: index === 0 ? "LATEST INVOICE" : `INVOICE ${index + 1}`,
        title: clip(item.title || "Invoice", 40) || "Invoice",
        metaLabel: "created",
        meta: formatWhen(item.event_at),
        href: item.entity_id ? `/quotations/${item.entity_id}?from=invoices` : "/invoices"
      });
    });

  return records;
}

function buildLanes(records) {
  const laneConfig = [
    { type: "note", label: "Notes" },
    { type: "followup", label: "Follow-ups" },
    { type: "rfq", label: "RFQs" },
    { type: "quotation", label: "Quotations" },
    { type: "invoice", label: "Invoices" }
  ];

  return laneConfig
    .map((lane) => ({
      ...lane,
      records: records.filter((record) => record.type === lane.type)
    }))
    .filter((lane) => lane.records.length > 0);
}

function layoutLanes(lanes) {
  const columns = 2;
  const laneStartY = 72;
  const laneGap = 46;
  const laneCardHeight = 118;
  const laneRowGap = 24;
  const laneHeaderHeight = 32;
  const lanePadding = 24;
  const results = [];
  let currentY = laneStartY;

  for (const lane of lanes) {
    const rowCount = Math.ceil(lane.records.length / columns);
    const laneHeight =
      lanePadding * 2 +
      laneHeaderHeight +
      rowCount * laneCardHeight +
      Math.max(0, rowCount - 1) * laneRowGap;

    results.push({
      ...lane,
      top: currentY,
      height: laneHeight
    });

    currentY += laneHeight + laneGap;
  }

  return results;
}

function getCanvasHeight(positionedLanes) {
  if (!positionedLanes.length) return 920;
  const maxBottom = Math.max(...positionedLanes.map((lane) => lane.top + lane.height));
  return Math.max(980, maxBottom + 120);
}

function LeadCard({ lead, signalCount, meta, isDark }) {
  return (
    <div
      className="absolute z-20 rounded-[28px] border shadow-[0_26px_88px_rgba(0,0,0,0.22)]"
      style={{
        left: "70px",
        top: "50%",
        width: "300px",
        transform: "translateY(-50%) perspective(1400px) rotateY(10deg) rotateX(4deg)",
        borderColor: isDark
          ? "rgba(255,255,255,0.22)"
          : "color-mix(in srgb, var(--glass-border-bright) 64%, var(--accent-blue) 36%)",
        background: isDark
          ? "linear-gradient(180deg, rgba(24,30,46,0.96), rgba(10,14,24,0.88))"
          : "linear-gradient(180deg, color-mix(in srgb, var(--glass-bg-elevated) 94%, rgba(255,255,255,0.3) 6%), color-mix(in srgb, var(--glass-bg) 96%, rgba(255,255,255,0.12) 4%))"
      }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />
      <div className="relative px-5 py-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-white/14 bg-white/8 text-[var(--accent-amber)]">
            <GraphIcon type="lead" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="mono-label text-[10px] text-[var(--text-dim)]">LEAD COMMAND</p>
            <h3 className="mt-2 text-lg font-semibold text-[var(--text-strong)]">{lead?.title ?? "Lead"}</h3>
            <p className="mt-2 text-sm text-[var(--text-soft)]">
              {lead?.company_name ?? "Unassigned company"}
              {lead?.company_contact_name ? ` · ${lead.company_contact_name}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/8 pt-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-white/8 px-2 text-sm font-semibold text-[var(--text-strong)]">
              {signalCount}
            </span>
            <span className="mono-label text-[10px] text-[var(--text-dim)]">signals</span>
          </div>
          <p className="text-[11px] text-[var(--text-dim)]">{meta}</p>
        </div>
      </div>
    </div>
  );
}

function RecordCard({ record, laneIndex, recordIndex, isDark }) {
  const Wrapper = record.href ? Link : "div";
  const wrapperProps = record.href ? { href: record.href } : {};

  return (
    <Wrapper
      {...wrapperProps}
      className="group relative block min-h-[118px] rounded-[22px] border shadow-[0_18px_46px_rgba(0,0,0,0.16)] backdrop-blur-xl transition duration-200 hover:-translate-y-0.5"
      style={{
        animation: `lead-node-glow 3.2s ease-in-out ${0.18 + laneIndex * 0.2 + recordIndex * 0.08}s infinite`,
        transform:
          recordIndex % 2 === 0
            ? "perspective(1200px) rotateY(-10deg) rotateX(6deg)"
            : "perspective(1200px) rotateY(-7deg) rotateX(4deg)",
        borderColor: isDark
          ? "color-mix(in srgb, var(--accent-teal) 18%, var(--glass-border) 82%)"
          : "color-mix(in srgb, var(--accent-blue) 18%, var(--glass-border) 82%)",
        background: isDark
          ? "linear-gradient(180deg, rgba(16,22,36,0.92), rgba(8,12,22,0.86))"
          : "linear-gradient(180deg, color-mix(in srgb, var(--glass-bg-elevated) 90%, rgba(255,255,255,0.22) 10%), color-mix(in srgb, var(--glass-bg) 96%, rgba(255,255,255,0.08) 4%))"
      }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />
      <div
        className="pointer-events-none absolute inset-0 rounded-[22px]"
        style={{
          background: isDark
            ? "linear-gradient(180deg, rgba(255,255,255,0.05), transparent 32%, rgba(0,201,167,0.06))"
            : "linear-gradient(180deg, rgba(255,255,255,0.22), transparent 34%, color-mix(in srgb, var(--accent-blue) 8%, transparent))"
        }}
      />
      <div className="relative flex h-full flex-col justify-between px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mono-label text-[10px] text-[var(--text-dim)]">{record.kicker}</p>
            <h4 className="mt-2 text-sm font-semibold text-[var(--text-strong)]">{record.title}</h4>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-white/10 bg-white/6 text-[var(--accent-teal)]">
            <GraphIcon type={record.type} />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/8 pt-3">
          <span className="mono-label text-[10px] text-[var(--text-dim)]">{record.metaLabel}</span>
          <span className="text-[11px] text-[var(--text-dim)]">{record.meta}</span>
        </div>
      </div>
    </Wrapper>
  );
}

function LaneBlock({ lane, laneIndex, isDark }) {
  return (
    <div
      className="absolute left-[660px] w-[840px] rounded-[28px] border px-6 py-6 shadow-[0_18px_54px_rgba(0,0,0,0.12)] backdrop-blur-xl"
      style={{
        top: `${lane.top}px`,
        borderColor: isDark
          ? "rgba(255,255,255,0.1)"
          : "color-mix(in srgb, var(--glass-border) 78%, var(--accent-blue) 22%)",
        background: isDark
          ? "linear-gradient(180deg, rgba(12,18,30,0.88), rgba(8,12,22,0.82))"
          : "linear-gradient(180deg, color-mix(in srgb, var(--glass-bg-elevated) 88%, rgba(255,255,255,0.24) 12%), color-mix(in srgb, var(--glass-bg) 94%, rgba(255,255,255,0.08) 6%))"
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <p className="page-kicker">{lane.label}</p>
        <span className="inline-flex rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[11px] font-medium text-[var(--text-soft)]">
          {lane.records.length}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-6">
        {lane.records.map((record, recordIndex) => (
          <RecordCard key={record.id} record={record} laneIndex={laneIndex} recordIndex={recordIndex} isDark={isDark} />
        ))}
      </div>
    </div>
  );
}

function GraphCanvas({
  lead,
  records,
  positionedLanes,
  canvasWidth,
  canvasHeight,
  leadX,
  leadY,
  isDark,
  expanded = false,
  zoom = 1
}) {
  return (
    <div
      className={`overflow-auto rounded-[28px] border border-[var(--glass-border)] ${
        expanded ? "h-full w-full" : "mt-2"
      }`}
    >
      <div
        className="relative p-6 lg:p-8"
        style={{
          width: `${canvasWidth * zoom}px`,
          minHeight: `${canvasHeight * zoom}px`,
          background: isDark
            ? [
                "radial-gradient(circle at 38% 46%, rgba(61,142,245,0.16), transparent 14%)",
                "radial-gradient(circle at 76% 18%, rgba(0,201,167,0.08), transparent 18%)",
                "linear-gradient(180deg, rgba(8,12,22,0.96), rgba(6,10,18,0.94))"
              ].join(", ")
            : [
                "radial-gradient(circle at 38% 46%, rgba(47,111,228,0.14), transparent 16%)",
                "radial-gradient(circle at 78% 18%, rgba(15,174,150,0.08), transparent 20%)",
                "linear-gradient(180deg, #ffffff, #f4f7fb)"
              ].join(", ")
        }}
      >
        <div className="absolute inset-0 dot-grid opacity-25" />
        <div className="absolute inset-0 mesh-bg opacity-50" />

        <div
          className="absolute inset-0 origin-top-left"
          style={{
            width: `${canvasWidth}px`,
            height: `${canvasHeight}px`,
            transform: `scale(${zoom})`
          }}
        >
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${canvasWidth} ${canvasHeight}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id={expanded ? "lead-graph-line-base-expanded" : "lead-graph-line-base"} x1="0%" x2="100%" y1="0%" y2="0%">
              <stop offset="0%" stopColor={isDark ? "rgba(61,142,245,0.12)" : "rgba(47,111,228,0.18)"} />
              <stop offset="50%" stopColor={isDark ? "rgba(0,201,167,0.46)" : "rgba(15,174,150,0.44)"} />
              <stop offset="100%" stopColor={isDark ? "rgba(61,142,245,0.12)" : "rgba(47,111,228,0.18)"} />
            </linearGradient>
            <linearGradient id={expanded ? "lead-graph-line-shine-expanded" : "lead-graph-line-shine"} x1="0%" x2="100%" y1="0%" y2="0%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="45%" stopColor="rgba(255,255,255,0)" />
              <stop offset="60%" stopColor={isDark ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.98)"} />
              <stop offset="72%" stopColor={isDark ? "rgba(0,201,167,0.95)" : "rgba(15,174,150,0.92)"} />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>

          {positionedLanes.map((lane, laneIndex) => {
            const targetX = 660;
            const targetY = lane.top + lane.height / 2;
            return (
              <g key={`line-${expanded ? "expanded-" : ""}${lane.type}`}>
                <path
                  d={`M ${leadX} ${leadY} C 470 ${leadY}, 560 ${targetY}, ${targetX} ${targetY}`}
                  fill="none"
                  stroke={`url(#${expanded ? "lead-graph-line-base-expanded" : "lead-graph-line-base"})`}
                  strokeWidth="2"
                  opacity="0.95"
                />
                <path
                  d={`M ${leadX} ${leadY} C 470 ${leadY}, 560 ${targetY}, ${targetX} ${targetY}`}
                  fill="none"
                  stroke={`url(#${expanded ? "lead-graph-line-shine-expanded" : "lead-graph-line-shine"})`}
                  strokeWidth="3.2"
                  strokeDasharray="26 170"
                  style={{
                    animation: `lead-signal-flow 2.9s linear ${0.22 + laneIndex * 0.22}s infinite`
                  }}
                />
              </g>
            );
          })}
        </svg>

        <LeadCard
          lead={lead}
          signalCount={records.length}
          meta={formatWhen(lead?.updated_at ?? lead?.created_at)}
          isDark={isDark}
        />

        {positionedLanes.length ? (
          positionedLanes.map((lane, laneIndex) => (
            <LaneBlock key={lane.type} lane={lane} laneIndex={laneIndex} isDark={isDark} />
          ))
        ) : (
          <div className="absolute left-[660px] top-[120px] z-10 w-[520px] rounded-[20px] border border-dashed border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg)_88%,transparent)] px-4 py-4 text-sm text-[var(--text-soft)]">
            No linked notes, follow-ups, RFQs, quotations, or invoices yet for this lead.
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

export function LeadRelationshipGraph({ lead, notes = [], followups = [], rfqs = [], timeline = [] }) {
  const { isDark } = useThemeMode();
  const [expanded, setExpanded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [zoom, setZoom] = useState(1);
  const records = buildRecords({ lead, notes, followups, rfqs, timeline });
  const lanes = buildLanes(records);
  const positionedLanes = layoutLanes(lanes);
  const canvasHeight = getCanvasHeight(positionedLanes);
  const canvasWidth = 1600;
  const leadX = 370;
  const leadY = canvasHeight / 2;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!expanded) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setExpanded(false);
        return;
      }

      if (event.key === "+" || event.key === "=") {
        setZoom((current) => Math.min(2.4, Number((current + 0.1).toFixed(2))));
      }

      if (event.key === "-" || event.key === "_") {
        setZoom((current) => Math.max(0.6, Number((current - 0.1).toFixed(2))));
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded) {
      setZoom(1);
    }
  }, [expanded]);

  return (
    <>
      <div className="mt-4 panel overflow-hidden p-6 lg:p-7">
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="btn-secondary inline-flex items-center gap-2 px-3 py-2 text-sm"
          >
            <ExpandIcon className="h-4 w-4" />
            <span>Expand canvas</span>
          </button>
        </div>

        <GraphCanvas
          lead={lead}
          records={records}
          positionedLanes={positionedLanes}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          leadX={leadX}
          leadY={leadY}
          isDark={isDark}
          zoom={1}
        />
      </div>
      {mounted && expanded
        ? createPortal(
            <div className="fixed inset-0 z-[9999] bg-black/38 backdrop-blur-[12px]">
              <div className="absolute inset-0">
                <div
                  className="relative flex h-full w-full flex-col overflow-hidden"
                  style={{
                    background: isDark
                      ? "linear-gradient(180deg, rgba(9,13,24,0.995), rgba(6,9,18,0.99))"
                      : "linear-gradient(180deg, rgba(247,249,252,0.995), rgba(239,243,249,0.99))"
                  }}
                >
                  <div className="relative z-20 flex items-center justify-between gap-4 border-b border-[var(--glass-border)] px-6 py-4 lg:px-8">
                  <div>
                    <p className="page-kicker">Related Activity Canvas</p>
                      <p className="mt-1 text-sm text-[var(--text-soft)]">Focused command view with free scroll in both directions.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="hidden items-center gap-2 rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_88%,transparent)] px-2 py-1.5 md:flex">
                        <button
                          type="button"
                          onClick={() => setZoom((current) => Math.max(0.6, Number((current - 0.1).toFixed(2))))}
                          className="btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-full p-0"
                          aria-label="Zoom out canvas"
                        >
                          <ZoomOutIcon className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoom(1)}
                          className="btn-secondary inline-flex h-9 items-center justify-center rounded-full px-3 py-0 text-xs"
                          aria-label="Reset canvas zoom"
                        >
                          <ResetZoomIcon className="mr-1.5 h-4 w-4" />
                          {Math.round(zoom * 100)}%
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoom((current) => Math.min(2.4, Number((current + 0.1).toFixed(2))))}
                          className="btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-full p-0"
                          aria-label="Zoom in canvas"
                        >
                          <ZoomInIcon className="h-4 w-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpanded(false)}
                        className="btn-secondary inline-flex items-center gap-2 px-3 py-2 text-sm"
                        aria-label="Close full-size canvas"
                      >
                        <CloseIcon className="h-4 w-4" />
                        <span>Close</span>
                      </button>
                    </div>
                  </div>

                  <div className="min-h-0 flex-1 overflow-hidden p-4 lg:p-6">
                    <GraphCanvas
                      lead={lead}
                      records={records}
                      positionedLanes={positionedLanes}
                      canvasWidth={canvasWidth}
                      canvasHeight={canvasHeight}
                      leadX={leadX}
                      leadY={leadY}
                      isDark={isDark}
                      expanded
                      zoom={zoom}
                    />
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
