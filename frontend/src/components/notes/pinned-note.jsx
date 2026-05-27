"use client";

import { useState } from "react";

export function PinnedNote({ note, onUnpin }) {
  const [expanded, setExpanded] = useState(false);
  if (!note) return null;
  return (
    <div className="panel bg-[var(--background)] p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Pinned note</p>
        <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => void onUnpin(note.id, false)}>
          Unpin
        </button>
      </div>
      <p className={`mt-2 whitespace-pre-wrap text-sm ${expanded ? "max-h-none" : "max-h-12 overflow-hidden"} md:max-h-none`}>{note.body}</p>
      <button type="button" className="mt-2 text-xs text-[var(--primary)] md:hidden" onClick={() => setExpanded((v) => !v)}>
        {expanded ? "Collapse" : "Expand"}
      </button>
    </div>
  );
}
