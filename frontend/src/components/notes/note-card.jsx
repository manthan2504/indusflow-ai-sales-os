"use client";

import { useMemo, useState } from "react";
import { authorInitials, formatRelativeTime, formatShortDate, NOTE_TYPE_BADGE, NOTE_TYPE_LABELS } from "./note-utils";

function highlight(text, query) {
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx < 0) return text;
  return <>{text.slice(0, idx)}<mark className="bg-[var(--primary-light)]/35">{text.slice(idx, idx + q.length)}</mark>{text.slice(idx + q.length)}</>;
}

export function NoteCard({ note, canManage, query, onUpdate, onDelete, onPin, onSummarise, simplified = false, leadLink }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [fading, setFading] = useState(false);
  const [summarising, setSummarising] = useState(false);
  const [expandedSummary, setExpandedSummary] = useState(false);
  const timeLabel = useMemo(() => note.interaction_date ? formatShortDate(note.interaction_date) : formatRelativeTime(note.created_at), [note]);

  async function confirmRemove() {
    setFading(true);
    await new Promise((resolve) => setTimeout(resolve, 180));
    await onDelete(note.id);
  }

  return (
    <article className={`panel bg-[var(--background)] p-3 transition-opacity ${fading ? "opacity-0" : "opacity-100"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${NOTE_TYPE_BADGE[note.note_type]}`}>{NOTE_TYPE_LABELS[note.note_type] ?? "General"}</span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--anchor)]/15 text-xs font-semibold text-[var(--anchor)]">{authorInitials(note.created_by_name)}</span>
          <span className="text-xs text-[var(--text-secondary)]">{timeLabel}</span>
          {note.is_pinned ? <span className="text-xs">[PIN]</span> : null}
        </div>

        {!simplified ? (
          <div className="hidden items-center gap-2 md:flex">
            {canManage ? <button className="text-xs text-[var(--text-secondary)]" onClick={() => setEditing(true)}>Edit</button> : null}
            <button className="text-xs text-[var(--text-secondary)]" onClick={() => void onPin(note.id, !note.is_pinned)}>{note.is_pinned ? "Unpin" : "Pin"}</button>
            {canManage ? <button className="text-xs text-[var(--critical)]" onClick={() => setConfirmDelete((v) => !v)}>Delete</button> : null}
          </div>
        ) : null}

        {!simplified ? (
          <div className="md:hidden">
            <button className="text-sm" onClick={() => setMenuOpen((v) => !v)}>...</button>
            {menuOpen ? (
              <div className="panel absolute right-4 z-10 mt-1 flex flex-col gap-1 rounded-md p-2 text-xs">
                {canManage ? <button onClick={() => { setEditing(true); setMenuOpen(false); }}>Edit</button> : null}
                <button onClick={() => { void onPin(note.id, !note.is_pinned); setMenuOpen(false); }}>{note.is_pinned ? "Unpin" : "Pin"}</button>
                {canManage ? <button className="text-[var(--critical)]" onClick={() => { setConfirmDelete(true); setMenuOpen(false); }}>Delete</button> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {leadLink ? <div className="mt-1 text-xs text-[var(--text-secondary)]">Lead: {leadLink}</div> : null}

      {editing ? (
        <div className="mt-3">
          <textarea
            className="input-ui w-full p-2 text-sm"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                setBody(note.body);
              }
            }}
          />
          <div className="mt-2 flex items-center gap-2">
            <button className="btn-primary px-3 py-1 text-xs" onClick={async () => { await onUpdate(note.id, { body: body.trim() }); setEditing(false); }}>Save</button>
            <button className="btn-secondary px-3 py-1 text-xs" onClick={() => { setEditing(false); setBody(note.body); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <p className="mt-2 whitespace-pre-wrap text-sm">{highlight(note.body, query)}</p>
      )}

      {String(note.body ?? "").length > 150 ? (
        <div className="mt-2">
          {note.ai_summary ? (
            <button className="text-xs text-[var(--primary)]" onClick={() => setExpandedSummary((prev) => !prev)}>
              {expandedSummary ? "Hide AI Summary" : "AI Summary"}
            </button>
          ) : (
            <button
              className="text-xs text-[var(--primary)]"
              disabled={summarising}
              onClick={async () => {
                if (!onSummarise) return;
                setSummarising(true);
                try {
                  await onSummarise(note.id);
                  setExpandedSummary(true);
                } finally {
                  setSummarising(false);
                }
              }}
            >
              {summarising ? "Summarising..." : "Summarise"}
            </button>
          )}
        </div>
      ) : null}

      {note.ai_summary && expandedSummary ? (
        <div className="mt-3 space-y-2 rounded-md border border-[var(--border)] p-2 text-xs">
          {["KEY POINTS", "REQUIREMENTS", "OBJECTIONS", "NEXT STEPS"].map((label, idx) => {
            const match = String(note.ai_summary).match(new RegExp(`${label}:\\s*([^]+?)(?=(KEY POINTS|REQUIREMENTS|OBJECTIONS|NEXT STEPS):|$)`, "i"));
            const value = match?.[1]?.trim() || "-";
            const colors = ["border-l-sky-400", "border-l-emerald-400", "border-l-amber-400", "border-l-fuchsia-400"];
            return (
              <div key={label} className={`border-l-2 ${colors[idx]} pl-2`}>
                <p className="font-semibold">{label.replace("KEY POINTS", "Key points").replace("NEXT STEPS", "Next steps").replace("REQUIREMENTS", "Requirements").replace("OBJECTIONS", "Objections")}</p>
                <p className="text-[var(--text-secondary)]">{value}</p>
              </div>
            );
          })}
        </div>
      ) : null}

      {note.contact_person ? (
        <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-secondary)]">
          <span aria-hidden="true">Person:</span>
          <span>{note.contact_person.name}{note.contact_person.title ? ` - ${note.contact_person.title}` : ""}</span>
        </div>
      ) : null}

      {note.updated_at && note.updated_at !== note.created_at ? (
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Edited {formatRelativeTime(note.updated_at)}</p>
      ) : null}

      {confirmDelete ? (
        <div className="mt-3 flex items-center gap-2 rounded-md border border-[var(--border)] p-2 text-sm">
          <span>Delete this note?</span>
          <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button className="btn-primary px-2 py-1 text-xs" onClick={() => void confirmRemove()}>Delete</button>
        </div>
      ) : null}
    </article>
  );
}
