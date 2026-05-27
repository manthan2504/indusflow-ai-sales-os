"use client";

export function MarkWonModal({ open, form, setForm, onClose, onSubmit }) {
  if (!open) return null;
  return <div className="fixed inset-0 z-40 bg-black/30"><div className="panel mx-auto mt-28 w-full max-w-md p-4"><h3 className="font-semibold">Mark RFQ Won</h3><input className="input-ui mt-3 w-full px-3 py-2" placeholder="PO Number" value={form.po_number ?? ""} onChange={(e) => setForm((p) => ({ ...p, po_number: e.target.value }))} /><input className="input-ui mt-2 w-full px-3 py-2" type="date" value={form.po_date ?? ""} onChange={(e) => setForm((p) => ({ ...p, po_date: e.target.value }))} /><input className="input-ui mt-2 w-full px-3 py-2" type="number" placeholder="PO Value" value={form.po_value ?? ""} onChange={(e) => setForm((p) => ({ ...p, po_value: e.target.value }))} /><div className="mt-4 flex justify-end gap-2"><button className="btn-secondary px-3 py-2" onClick={onClose}>Cancel</button><button className="btn-primary px-3 py-2" onClick={onSubmit}>Submit</button></div></div></div>;
}
