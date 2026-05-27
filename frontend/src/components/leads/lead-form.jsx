"use client";

import { useEffect, useState } from "react";
import { getStoredToken } from "@/lib/auth-storage";

export function LeadForm({ open, onClose, onSubmit, submitting }) {
  const [title, setTitle] = useState("");
  const [companySearch, setCompanySearch] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [options, setOptions] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [contactId, setContactId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (companySearch.trim().length < 2) {
      setOptions([]);
      return;
    }
    const controller = new AbortController();
    const token = getStoredToken();
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies?search=${encodeURIComponent(companySearch)}&limit=8`, {
      signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => res.json())
      .then((body) => setOptions(body.data ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, [companySearch]);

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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/35 p-4 backdrop-blur-sm">
      <div className="panel mx-auto max-w-lg p-6">
        <h3 className="text-lg font-semibold">Create Lead</h3>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) {
              setError("Title is required");
              return;
            }
            onSubmit({ title, company_id: companyId || null, contact_id: contactId || null });
          }}
        >
          <div>
            <label className="mb-1 block text-sm text-[var(--text-secondary)]">Company</label>
            <input
              className="input-ui w-full px-3 py-2"
              value={companySearch}
              onChange={(e) => {
                setCompanySearch(e.target.value);
                setCompanyId("");
              }}
              placeholder="Type at least 2 characters"
            />
            {options.length ? (
              <div className="panel mt-1 rounded-md bg-[var(--surface)]">
                {options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[color:var(--primary)]/10"
                    onClick={() => {
                      setCompanyId(option.id);
                      setCompanySearch(option.company_name);
                      setOptions([]);
                    }}
                  >
                    {option.company_name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {companyId ? (
            <div>
              <label className="mb-1 block text-sm text-[var(--text-secondary)]">Contact Person</label>
              <select className="input-ui w-full px-3 py-2 text-sm" value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">Select contact (optional)</option>
                {contacts.map((contact) => (
                  <option key={contact.id} value={contact.id}>
                    {contact.name} - {contact.email}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-sm text-[var(--text-secondary)]">Title <span className="text-[var(--critical)]">*</span></label>
            <input
              className={`input-ui w-full px-3 py-2 ${error ? "input-error" : ""}`}
              value={title}
              onBlur={() => setError(title.trim() ? "" : "Title is required")}
              onChange={(e) => { setTitle(e.target.value); if (error) setError(""); }}
              placeholder="Opportunity title"
            />
            {error ? <p className="mt-1 text-xs text-[var(--critical)]">{error}</p> : null}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button disabled={submitting} className="btn-primary px-4 py-2 text-sm font-medium disabled:opacity-60">{submitting ? "Creating..." : "Create"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
