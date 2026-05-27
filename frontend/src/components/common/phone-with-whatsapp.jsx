function digitsOnly(phone) {
  return String(phone ?? "").replace(/[^\d]/g, "");
}

export function PhoneWithWhatsApp({ phone }) {
  if (!phone) {
    return <span className="text-[var(--text-secondary)]">-</span>;
  }
  const digits = digitsOnly(phone);
  return (
    <span className="inline-flex items-center gap-2">
      <a href={`tel:${phone}`} className="text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline">
        {phone}
      </a>
      {digits ? (
        <a
          href={`https://wa.me/${digits}`}
          target="_blank"
          rel="noreferrer"
          className="text-[var(--warning)] hover:text-[var(--primary)]"
          aria-label="Open WhatsApp"
        >
          WA
        </a>
      ) : null}
    </span>
  );
}
