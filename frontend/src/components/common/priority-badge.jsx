const PRIORITY_STYLES = {
  high: "bg-[var(--critical)]/15 text-[var(--critical)] border-[var(--critical)]/35",
  medium: "bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35",
  low: "bg-[var(--anchor)]/15 text-[var(--anchor)] border-[var(--anchor)]/35"
};

export function PriorityBadge({ priority }) {
  const cls = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.medium;
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {priority ?? "medium"}
    </span>
  );
}
