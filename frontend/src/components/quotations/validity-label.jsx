"use client";

export function getValidityState(quotation) {
  if (!quotation?.valid_until || quotation.status === "draft") return null;
  if (["accepted", "rejected", "superseded"].includes(quotation.status)) return null;
  const today = new Date(new Date().toDateString());
  const validUntil = new Date(quotation.valid_until);
  const days = Math.ceil((validUntil - today) / 86400000);
  if (days < 0) return { text: `Expired ${Math.abs(days)} days ago`, className: "text-red-600 font-medium", urgent: true };
  if (days === 0) return { text: "Expires today", className: "text-red-600 font-semibold", urgent: true };
  if (days <= 3) return { text: `Expires in ${days} days`, className: "text-red-600", urgent: true };
  if (days <= 7) return { text: `Expires in ${days} days`, className: "text-amber-600", urgent: false };
  return { text: `Valid for ${days} days`, className: "text-[var(--text-secondary)]", urgent: false };
}

export function ValidityLabel({ quotation }) {
  const state = getValidityState(quotation);
  if (!state) return null;
  return (
    <span className={`inline-flex items-center gap-1 text-sm ${state.className}`}>
      {state.urgent ? <span className="h-2 w-2 animate-pulse rounded-full bg-current" /> : <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>}
      {state.text}
    </span>
  );
}
