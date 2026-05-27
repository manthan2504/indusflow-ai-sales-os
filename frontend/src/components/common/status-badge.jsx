const STATUS_STYLES = {
  won: "bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35",
  lost: "bg-[var(--critical)]/15 text-[var(--critical)] border-[var(--critical)]/35",
  negotiation: "bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/35",
  proposal_sent: "bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35",
  qualified: "bg-[var(--primary-light)]/15 text-[var(--primary-light)] border-[var(--primary-light)]/35",
  new: "bg-[var(--anchor)]/15 text-[var(--anchor)] border-[var(--anchor)]/35"
};

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] ?? STATUS_STYLES.new;
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {String(status ?? "new").replace("_", " ")}
    </span>
  );
}
