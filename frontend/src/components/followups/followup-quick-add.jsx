"use client";

import { useEffect, useState } from "react";
import { getStoredToken } from "@/lib/auth-storage";
import { FOLLOWUP_PRIORITIES, FOLLOWUP_TYPES } from "./followup-utils";

export function FollowupQuickAdd({ onCreate, onFocusRef, companyId }) {
  const [form, setForm] = useState({ title: "", type: "call", due_date: "", priority: "medium", contact_id: "" });
  const [contacts, setContacts] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const nextErrors = {
      title: form.title.trim() ? "" : "Title is required",
      due_date: form.due_date ? "" : "Due date is required"
    };
    setErrors(nextErrors);
    if (nextErrors.title || nextErrors.due_date) return;
    setSubmitting(true);
    await onCreate(form);
    setSubmitting(false);
    setForm({ title: "", type: "call", due_date: "", priority: "medium", contact_id: "" });
  }
  useEffect(() => {
    if (!companyId) {
      setContacts([]);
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
  return (
    <form className="panel p-3" onSubmit={submit}>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-6">
        <input
          ref={onFocusRef}
          className={`input-ui px-3 py-2 text-sm md:col-span-2 ${errors.title ? "input-error" : ""}`}
          placeholder="Add follow-up title"
          value={form.title}
          onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              void submit(e);
            }
          }}
        />
        <select className="input-ui px-3 py-2 text-sm" value={form.type} onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value }))}>
          {FOLLOWUP_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
        </select>
        <select className="input-ui px-3 py-2 text-sm" value={form.contact_id} onChange={(e) => setForm((prev) => ({ ...prev, contact_id: e.target.value }))}>
          <option value="">Contact person</option>
          {contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} - {contact.designation || "Contact"}</option>)}
        </select>
        <input type="date" className={`input-ui px-3 py-2 text-sm ${errors.due_date ? "input-error" : ""}`} value={form.due_date} onChange={(e) => setForm((prev) => ({ ...prev, due_date: e.target.value }))} />
        <div className="flex gap-2">
          <select className="input-ui min-w-0 flex-1 px-3 py-2 text-sm" value={form.priority} onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}>
            {FOLLOWUP_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
          <button type="submit" disabled={submitting} className="btn-primary px-3 py-2 text-sm font-medium disabled:opacity-60">{submitting ? "Adding..." : "Add"}</button>
        </div>
      </div>
      {errors.title ? <p className="mt-2 text-xs text-[var(--critical)]">{errors.title}</p> : null}
      {errors.due_date ? <p className="mt-1 text-xs text-[var(--critical)]">{errors.due_date}</p> : null}
    </form>
  );
}
