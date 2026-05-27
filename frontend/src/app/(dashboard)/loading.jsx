export default function DashboardLoading() {
  return (
    <div className="space-y-4">
      <div className="skeleton-shimmer h-9 w-56 rounded-lg" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="panel p-4">
            <div className="skeleton-shimmer h-3 w-24 rounded-md" />
            <div className="mt-3 skeleton-shimmer h-7 w-20 rounded-md" />
          </div>
        ))}
      </div>

      <div className="panel p-4">
        <div className="mb-3 grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="skeleton-shimmer h-9 w-full rounded-md" />
          ))}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, row) => (
            <div key={row} className="grid grid-cols-6 gap-3 border-b border-[var(--border)] py-3 last:border-b-0">
              {Array.from({ length: 6 }).map((__, col) => (
                <div key={col} className="skeleton-shimmer h-3 w-full rounded-md" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

