"use client";

function cls(...parts) {
  return parts.filter(Boolean).join(" ");
}

export function Skeleton({ width = "100%", height = "1rem", className = "" }) {
  return <div className={cls("skeleton-shimmer rounded-[12px]", className)} style={{ width, height }} />;
}

export function TableSkeleton({ columns = 5, rows = 5 }) {
  return (
    <div className="panel table-shell overflow-hidden p-4">
      <div className="table-head mb-3 grid gap-3 rounded-[16px] px-3 py-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, colIndex) => (
          <Skeleton key={`header-${colIndex}`} height="10px" width={colIndex === 0 ? "68%" : "52%"} className="opacity-70" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="table-row grid gap-3 border-b border-[var(--border)]/70 px-3 py-4 last:border-b-0" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, colIndex) => (
            <div key={colIndex} className="space-y-2">
              <Skeleton height="10px" width={colIndex === 0 ? "74%" : "86%"} />
              {colIndex < 2 ? <Skeleton height="10px" width="42%" className="opacity-65" /> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-3">
              <Skeleton width="72px" height="10px" className="opacity-75" />
              <Skeleton width="96px" height="30px" />
            </div>
            <Skeleton width="44px" height="44px" className="rounded-[14px]" />
          </div>
          <div className="mt-5 space-y-2">
            <Skeleton width="92%" height="10px" />
            <Skeleton width="64%" height="10px" className="opacity-70" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="panel p-6">
      <Skeleton width="84px" height="10px" className="opacity-75" />
      <Skeleton width="36%" height="30px" className="mt-3" />
      <div className="mt-4 flex flex-wrap gap-2">
        <Skeleton width="84px" height="28px" className="rounded-full" />
        <Skeleton width="92px" height="28px" className="rounded-full" />
        <Skeleton width="72px" height="28px" className="rounded-full" />
      </div>
      <div className="mt-5 flex gap-3 border-b border-[var(--border)]/70 pb-4">
        <Skeleton width="110px" height="18px" className="rounded-full" />
        <Skeleton width="110px" height="18px" className="rounded-full" />
        <Skeleton width="110px" height="18px" className="rounded-full" />
      </div>
      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="rounded-[16px] border border-[var(--glass-border)] bg-[var(--glass-bg)]/70 p-4">
            <Skeleton width="34%" height="10px" className="opacity-75" />
            <Skeleton width="82%" height="14px" className="mt-3" />
            <Skeleton width="56%" height="14px" className="mt-2 opacity-80" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function NoteListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="panel p-4">
          <div className="flex items-center justify-between gap-3">
            <Skeleton width="96px" height="12px" className="opacity-75" />
            <Skeleton width="64px" height="24px" className="rounded-full" />
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton width="94%" height="12px" />
            <Skeleton width="88%" height="12px" />
            <Skeleton width="58%" height="12px" className="opacity-80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ActivityFeedSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="panel flex items-start gap-3 p-4">
          <Skeleton width="12px" height="12px" className="mt-1 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton width="72%" height="12px" />
            <Skeleton width="48%" height="10px" className="opacity-75" />
          </div>
          <Skeleton width="56px" height="10px" className="opacity-65" />
        </div>
      ))}
    </div>
  );
}

export function AIOutputSkeleton() {
  return (
    <div className="rounded-[18px] border border-[color:color-mix(in_srgb,var(--accent-blue)_16%,var(--glass-border)_84%)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_88%,rgba(61,142,245,0.08)_12%)] p-4">
      <div className="mb-4 flex items-center gap-2">
        <Skeleton width="10px" height="10px" className="rounded-full" />
        <Skeleton width="110px" height="10px" className="opacity-75" />
      </div>
      <div className="space-y-2">
        <Skeleton width="90%" height="14px" />
        <Skeleton width="75%" height="14px" />
        <Skeleton width="85%" height="14px" />
        <Skeleton width="60%" height="14px" />
      </div>
    </div>
  );
}
