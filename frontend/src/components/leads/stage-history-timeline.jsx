export function StageHistoryTimeline({ history }) {
  return (
    <div className="panel p-4">
      <h3 className="text-sm font-semibold">Stage History</h3>
      <div className="mt-4 space-y-3">
        {history.map((item) => (
          <div key={item.id} className="relative pl-5">
            <span className="absolute left-0 top-1.5 h-2 w-2 rounded-full bg-[var(--primary)]" />
            <p className="text-sm">
              {item.changed_by_name ?? "Unknown"} moved{" "}
              <span className="text-[var(--text-secondary)]">{item.from_stage ?? "none"}</span> to{" "}
              <span className="font-medium">{item.to_stage}</span>
            </p>
            <p className="chip-mono text-[var(--text-secondary)]">{new Date(item.changed_at).toLocaleString()}</p>
          </div>
        ))}
        {!history.length ? <p className="text-sm text-[var(--text-secondary)]">No stage history yet.</p> : null}
      </div>
    </div>
  );
}
