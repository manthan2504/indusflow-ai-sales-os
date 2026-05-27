export const NOTE_TYPES = ["call", "meeting", "whatsapp", "rfq", "followup", "objection", "general"];

export const NOTE_TYPE_LABELS = {
  call: "Call",
  meeting: "Meeting",
  whatsapp: "WhatsApp",
  rfq: "RFQ",
  followup: "Followup",
  objection: "Objection",
  general: "General"
};

export const NOTE_TYPE_BADGE = {
  call: "bg-[var(--anchor)]/15 text-[var(--anchor)] border-[var(--anchor)]/35",
  meeting: "bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/35",
  whatsapp: "bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35",
  rfq: "bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35",
  followup: "bg-[var(--primary-light)]/15 text-[var(--primary-light)] border-[var(--primary-light)]/35",
  objection: "bg-[var(--critical)]/15 text-[var(--critical)] border-[var(--critical)]/35",
  general: "bg-[var(--text-secondary)]/15 text-[var(--text-secondary)] border-[var(--text-secondary)]/35"
};

export function authorInitials(name) {
  const parts = String(name ?? "U").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatRelativeTime(value) {
  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatShortDate(value) {
  if (!value) return "";
  const d = new Date(value);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
