function Icon({ children, className = "" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {children}
    </svg>
  );
}

export function FollowupTypeIcon({ type, className = "h-4 w-4" }) {
  if (type === "email") return <Icon className={className}><path d="M4 6h16v12H4z"/><path d="m4 8 8 6 8-6"/></Icon>;
  if (type === "whatsapp") return <Icon className={className}><path d="M12 3a8 8 0 0 0-6.9 12L4 21l6.2-1A8 8 0 1 0 12 3z"/><path d="M9.7 9.3c.5 2 1.9 3.5 3.9 4.1"/></Icon>;
  if (type === "meeting") return <Icon className={className}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></Icon>;
  if (type === "send_quote") return <Icon className={className}><path d="M8 7h8M8 11h8M8 15h5"/><path d="M6 3h9l3 3v15H6z"/></Icon>;
  if (type === "send_document") return <Icon className={className}><path d="M7 3h8l4 4v14H7z"/><path d="M15 3v5h5"/></Icon>;
  if (type === "site_visit") return <Icon className={className}><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2"/></Icon>;
  if (type === "other") return <Icon className={className}><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></Icon>;
  return <Icon className={className}><path d="M4 12h16"/><path d="M12 4v16"/></Icon>;
}

export function ClockIcon({ className = "h-4 w-4" }) {
  return <Icon className={className}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></Icon>;
}

export function DotsIcon({ className = "h-4 w-4" }) {
  return <Icon className={className}><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></Icon>;
}