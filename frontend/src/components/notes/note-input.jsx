"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getStoredToken } from "@/lib/auth-storage";
import { NOTE_TYPE_LABELS, NOTE_TYPES } from "./note-utils";

function draftKey(leadId) {
  return `encon_note_draft_${leadId}`;
}

export function NoteInput({ leadId, companyId, onSave, onToast }) {
  const [body, setBody] = useState("");
  const [noteType, setNoteType] = useState("general");
  const [contacts, setContacts] = useState([]);
  const [contactId, setContactId] = useState("");
  const [showDraftNotice, setShowDraftNotice] = useState(false);
  const textareaRef = useRef(null);
  const timerRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!leadId) return;
    const draft = window.localStorage.getItem(draftKey(leadId));
    if (draft) {
      setBody(draft);
      setShowDraftNotice(true);
    } else {
      setBody("");
      setShowDraftNotice(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (!companyId) {
      setContacts([]);
      setContactId("");
      return;
    }
    const token = getStoredToken();
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies/${companyId}/contacts`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => res.json())
      .then((body) => setContacts((body.data ?? []).filter((item) => item.is_active)))
      .catch(() => setContacts([]));
  }, [companyId]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = "auto";
    textareaRef.current.style.height = `${Math.max(textareaRef.current.scrollHeight, 80)}px`;
  }, [body]);

  useEffect(() => {
    if (!leadId) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (body.trim()) {
        window.localStorage.setItem(draftKey(leadId), body);
      }
    }, 2000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [body, leadId]);

  const isDisabled = useMemo(() => !body.trim(), [body]);

  async function handleSave() {
    if (isDisabled) return;
    if (!body.trim()) {
      setError("Note body is required");
      return;
    }
    setSaving(true);
    await onSave({ body: body.trim(), note_type: noteType, contact_id: contactId || null });
    setSaving(false);
    setBody("");
    setContactId("");
    setError("");
    setShowDraftNotice(false);
    window.localStorage.removeItem(draftKey(leadId));
    onToast?.("Note saved.");
  }

  return (
    <div className="panel p-4">
      {showDraftNotice ? (
        <div className="mb-2 flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm">
          <span>Draft restored</span>
          <button
            type="button"
            className="btn-secondary px-2 py-1 text-xs"
            onClick={() => {
              setBody("");
              setShowDraftNotice(false);
              window.localStorage.removeItem(draftKey(leadId));
            }}
          >
            Discard
          </button>
        </div>
      ) : null}

      <textarea
        ref={textareaRef}
        rows={3}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void handleSave();
          }
        }}
        className={`input-ui w-full resize-none p-3 text-sm ${error ? "input-error" : ""}`}
        placeholder="Write a note..."
      />
      {error ? <p className="mt-1 text-xs text-[var(--critical)]">{error}</p> : null}

      {body.length > 1000 ? (
        <p className="mt-1 text-xs text-[var(--text-secondary)]">{body.length} characters</p>
      ) : null}

      <div className="mt-3 hidden flex-wrap gap-2 md:flex">
        {NOTE_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className={`rounded-full border px-3 py-1 text-xs ${noteType === type ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`}
            onClick={() => setNoteType(type)}
          >
            {NOTE_TYPE_LABELS[type]}
          </button>
        ))}
      </div>

      <div className="mt-3 md:hidden">
        <select value={noteType} onChange={(e) => setNoteType(e.target.value)} className="input-ui w-full p-2 text-sm">
          {NOTE_TYPES.map((type) => (
            <option key={type} value={type}>{NOTE_TYPE_LABELS[type]}</option>
          ))}
        </select>
      </div>

      {contacts.length ? (
        <div className="mt-3">
          <label className="mb-1 block text-xs text-[var(--text-secondary)]">Contact person</label>
          <select className="input-ui w-full px-3 py-2 text-sm" value={contactId} onChange={(e) => setContactId(e.target.value)}>
            <option value="">No specific contact</option>
            {contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>{contact.name} - {contact.designation || "Contact"}</option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="mt-3 flex justify-end">
        <button type="button" disabled={isDisabled || saving} className="btn-primary px-4 py-2 text-sm disabled:opacity-50" onClick={() => void handleSave()}>
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  );
}
