"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { NoteCard } from "@/components/notes/note-card";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { useNotes } from "@/hooks/use-notes";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";

export default function NotesPage() {
  usePageTitle("Notes | IndusFlow AI Sales OS");
  const { user } = useAuth();
  const notes = useNotes();
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("all");
  const [selectedCompany, setSelectedCompany] = useState("all");
  const [type, setType] = useState("all");
  const [loadError, setLoadError] = useState("");

  const refresh = useCallback(async () => {
    setLoadError("");
    try {
      await notes.fetchGlobalNotes();
    } catch (err) {
      setLoadError(err?.message ?? "Failed to load notes");
    }
  }, [notes.fetchGlobalNotes]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useRefreshOnReturn(refresh);

  const authors = useMemo(() => Array.from(new Set(notes.items.map((n) => n.created_by_name).filter(Boolean))), [notes.items]);
  const baseFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.items.filter((note) => {
      if (author !== "all" && note.created_by_name !== author) return false;
      if (type !== "all" && note.note_type !== type) return false;
      if (!q) return true;
      const haystack = `${note.body ?? ""} ${note.lead_title ?? ""} ${note.company_name ?? ""} ${note.created_by_name ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [notes.items, query, author, type]);

  const companyCards = useMemo(() => {
    const counts = new Map();
    for (const note of baseFiltered) {
      const key = note.company_name?.trim() ? note.company_name : "Unassigned Company";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [baseFiltered]);

  const filtered = useMemo(() => {
    if (selectedCompany === "all") return baseFiltered;
    return baseFiltered.filter((note) => (note.company_name?.trim() ? note.company_name : "Unassigned Company") === selectedCompany);
  }, [baseFiltered, selectedCompany]);

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Notes</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Global view of recent notes across all leads.</p>
      </div>

      {loadError ? (
        <div className="panel border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-medium">Unable to load global notes</p>
          <p className="mt-1 break-all">{loadError}</p>
          <button type="button" onClick={refresh} className="btn-secondary mt-3 px-3 py-1.5 text-xs">Retry</button>
        </div>
      ) : null}

      <div className="panel grid grid-cols-1 gap-2 p-4 md:grid-cols-3">
        <input className="input-ui px-3 py-2 text-sm" placeholder="Search notes, lead, company" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input-ui px-3 py-2 text-sm" value={author} onChange={(e) => setAuthor(e.target.value)}>
          <option value="all">All authors</option>
          {authors.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select className="input-ui px-3 py-2 text-sm" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">All note types</option>
          <option value="general">General</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="rfq">RFQ</option>
          <option value="followup">Followup</option>
          <option value="objection">Objection</option>
          <option value="site_visit">Site Visit</option>
          <option value="internal_update">Internal Update</option>
        </select>
      </div>

      {!notes.loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => setSelectedCompany("all")}
            className={`panel cursor-pointer p-4 text-left transition hover:border-[var(--primary)] ${selectedCompany === "all" ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : ""}`}
          >
            <p className="text-base font-bold">All Companies</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">No of notes: {baseFiltered.length}</p>
          </button>
          {companyCards.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => setSelectedCompany(item.name)}
              className={`panel cursor-pointer p-4 text-left transition hover:border-[var(--primary)] ${selectedCompany === item.name ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : ""}`}
            >
              <p className="text-base font-bold">{item.name}</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">No of notes: {item.count}</p>
            </button>
          ))}
        </div>
      ) : null}

      {notes.loading ? <TableSkeleton columns={1} /> : null}
      {!notes.loading && !filtered.length ? (
        <div className="panel p-8 text-center">
          <p className="text-lg font-semibold">No notes found</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Try adjusting filters or add a note from any lead.</p>
          <Link href="/leads" className="btn-primary mt-3 inline-flex px-4 py-2 text-sm">Go to Leads</Link>
        </div>
      ) : null}
      <div className="space-y-3">
        {filtered.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            query={query}
            canManage={user?.id === note.created_by || user?.role === "admin"}
            onUpdate={notes.update}
            onDelete={notes.remove}
            onPin={notes.pin}
            leadLink={<Link href={`/leads/${note.lead_id}`} className="text-[var(--primary)] hover:underline">{note.lead_title ?? "Open lead"}{note.company_name ? ` - ${note.company_name}` : ""}</Link>}
          />
        ))}
      </div>
    </section>
  );
}

