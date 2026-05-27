"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

function formatBytes(size) {
  const value = Number(size || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentCard({ item, canDelete, onDownload, onDelete }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="panel flex items-center justify-between rounded-lg bg-[var(--background)] p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{item.file_name}</p>
        <p className="text-xs text-[var(--text-secondary)]">
          {item.category} • {formatBytes(item.file_size)} • {new Date(item.created_at).toLocaleString()}
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Uploaded by: {item.uploaded_by_name ?? item.uploaded_by ?? "-"}
        </p>
        {item.description ? <p className="text-xs text-[var(--text-secondary)]">{item.description}</p> : null}
      </div>
      <div className="ml-3 flex items-center gap-2">
        <button className="btn-secondary px-2 py-1 text-xs" onClick={() => onDownload(item)}>
          Download
        </button>
        {canDelete ? (
          <button
            className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]"
            onClick={() => setOpen(true)}
          >
            Delete
          </button>
        ) : null}
      </div>
      <ConfirmDialog open={open} title="Delete this document?" message="This cannot be undone." confirmLabel="Delete" onClose={() => setOpen(false)} onConfirm={() => { void onDelete(item.id); setOpen(false); }} />
    </div>
  );
}
