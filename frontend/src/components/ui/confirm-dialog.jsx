"use client";

import { useEffect } from "react";

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", onConfirm, onClose }) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event) {
      if (event.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="panel w-full max-w-md p-6" onClick={(event) => event.stopPropagation()}>
        <p className="page-kicker">Confirmation</p>
        <h3 className="mt-3 text-lg font-semibold text-[var(--text-strong)]">{title}</h3>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn-secondary px-3 py-2 text-sm" onClick={onClose}>Cancel</button>
          <button className="btn-primary px-3 py-2 text-sm font-medium" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
