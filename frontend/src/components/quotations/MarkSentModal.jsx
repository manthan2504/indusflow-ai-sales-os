"use client";

export function MarkSentModal({ open, quotation, sentToEmail, setSentToEmail, onClose, onConfirm }) {
  if (!open || !quotation) return null;
  const contactName = quotation.company_contact_name || quotation.contact_name || "[contact_name]";
  const template = `Dear ${contactName}\nPlease find attached our quotation ${quotation.quote_number} in response to your RFQ ${quotation.rfq_number || "[rfq_number]"} dated ${quotation.received_date || "[received_date]"}.\nThe quotation is valid until ${quotation.valid_until}.\nPlease contact us for any clarifications.`;
  return <div className="fixed inset-0 z-40 bg-black/30"><div className="panel mx-auto mt-16 w-full max-w-2xl p-4"><h3 className="font-semibold">Mark as Sent</h3><textarea className="input-ui mt-3 min-h-36 w-full px-3 py-2 text-sm" readOnly value={template} /><input className="input-ui mt-2 w-full px-3 py-2" placeholder="Recipient email" value={sentToEmail} onChange={(e) => setSentToEmail(e.target.value)} /><p className="mt-1 text-xs text-[var(--text-secondary)]">Defaults to selected customer contact email when available.</p><div className="mt-4 flex justify-end gap-2"><button className="btn-secondary px-3 py-2" onClick={onClose}>Cancel</button><button className="btn-primary px-3 py-2" onClick={onConfirm}>Confirm</button></div></div></div>;
}
