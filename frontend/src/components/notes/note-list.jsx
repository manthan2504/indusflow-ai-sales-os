"use client";

import { useMemo, useState } from "react";
import { NoteCard } from "./note-card";
import { NOTE_TYPE_LABELS } from "./note-utils";

const FILTERS = ["all", "call", "meeting", "whatsapp", "rfq", "objection", "general"];

export function NoteList({ notes, user, onUpdate, onDelete, onPin, onSummarise, onToast }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("new");

  const filtered = useMemo(() => {
    let list = [...notes];
    if (filter !== "all") list = list.filter((n) => n.note_type === filter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((n) => String(n.body ?? "").toLowerCase().includes(q));
    }
    list.sort((a, b) => sort === "new" ? new Date(b.created_at) - new Date(a.created_at) : new Date(a.created_at) - new Date(b.created_at));
    return list;
  }, [notes, filter, query, sort]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((type) => (
          <button key={type} className={`rounded-full border px-3 py-1 text-xs ${filter === type ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`} onClick={() => setFilter(type)}>
            {type === "all" ? "All" : NOTE_TYPE_LABELS[type]}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 md:flex-row">
        <input className="input-ui flex-1 p-2 text-sm" placeholder="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn-secondary px-3 py-2 text-sm" onClick={() => setSort((v) => (v === "new" ? "old" : "new"))}>
          {sort === "new" ? "Newest first" : "Oldest first"}
        </button>
      </div>

      <div className="space-y-2">
        {filtered.map((note) => (
          <div key={note.id} className="group relative">
            <NoteCard
              note={note}
              query={query}
              canManage={note.created_by === user?.id || user?.role === "admin"}
              onUpdate={onUpdate}
              onDelete={async (id) => {
                await onDelete(id);
                onToast?.("Note deleted.");
              }}
              onPin={onPin}
              onSummarise={onSummarise}
            />
          </div>
        ))}
      </div>

      {!filtered.length && !query.trim() && filter === "all" ? (
        <div className="panel bg-[var(--background)] p-6 text-center">
          <p className="text-2xl">Notes</p>
          <p className="mt-2 text-sm font-medium">No notes yet for this lead.</p>
          <p className="text-sm text-[var(--text-secondary)]">Add your first note - a call summary, WhatsApp thread, or RFQ details.</p>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">Tip: paste your WhatsApp conversation directly - the AI will summarize it for you (coming soon).</p>
        </div>
      ) : null}
    </div>
  );
}
