export default function AppLoading() {
  return (
    <div className="min-h-screen bg-[var(--background)] p-4 sm:p-6">
      <div className="mx-auto w-full max-w-7xl space-y-4">
        <div className="skeleton-shimmer h-10 w-64 rounded-lg" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="panel p-4">
              <div className="skeleton-shimmer h-3 w-32 rounded-md" />
              <div className="mt-3 skeleton-shimmer h-7 w-24 rounded-md" />
            </div>
          ))}
        </div>
        <div className="panel p-4">
          <div className="space-y-3">
            {Array.from({ length: 7 }).map((_, row) => (
              <div key={row} className="grid grid-cols-5 gap-3 border-b border-[var(--border)] py-3 last:border-b-0">
                {Array.from({ length: 5 }).map((__, col) => (
                  <div key={col} className="skeleton-shimmer h-3 w-full rounded-md" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

