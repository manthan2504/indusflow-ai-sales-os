"use client";

import Link from "next/link";
import { PhoneWithWhatsApp } from "@/components/common/phone-with-whatsapp";

export function CompanyTable({ companies, sortBy, sortDir, onSort, onEdit, onArchive, onDelete }) {
  function sortIndicator(key) {
    if (sortBy !== key) return "";
    return sortDir === "asc" ? " ↑" : " ↓";
  }

  return (
    <div className="panel table-shell overflow-x-auto">
      <table className="min-w-full divide-y divide-[var(--border)] text-sm">
        <thead className="table-head">
          <tr>
            {[
              ["company_name", "Company"],
              ["industry", "Industry"],
              ["company_type", "Type"],
              ["city", "City"]
            ].map(([key, label]) => (
              <th key={key} className="px-4 py-3 text-left">
                <button onClick={() => onSort(key)} className="font-medium text-[var(--text-muted-landing)] transition hover:text-[var(--text-strong)]">
                  {label}{sortIndicator(key)}
                </button>
              </th>
            ))}
            <th className="px-4 py-3 text-left font-medium text-[var(--text-muted-landing)]">Primary Contact</th>
            <th className="px-4 py-3 text-left font-medium text-[var(--text-muted-landing)]">Open Leads</th>
            <th className="px-4 py-3 text-left font-medium text-[var(--text-muted-landing)]">Last Activity</th>
            <th className="px-4 py-3 text-left font-medium text-[var(--text-muted-landing)]">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {companies.map((company) => (
            <tr key={company.id} className="table-row">
              <td className="px-4 py-3">
                <Link className="font-medium transition hover:text-[var(--accent-teal)] hover:underline" href={`/companies/${company.id}`}>
                  {company.company_name}
                </Link>
              </td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{company.industry ?? "-"}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{company.company_type ?? "-"}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{company.city ?? "-"}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">
                <div>{company.contact_person ?? "-"}</div>
                <PhoneWithWhatsApp phone={company.phone} />
              </td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{company.open_leads_count ?? 0}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">
                {company.last_activity_at ? new Date(company.last_activity_at).toLocaleDateString() : "-"}
              </td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <button className="btn-secondary px-2 py-1 text-xs" onClick={() => onEdit(company)}>Edit</button>
                  <button className="btn-secondary px-2 py-1 text-xs" onClick={() => onArchive(company)}>Archive</button>
                  <button className="rounded-full border border-[var(--critical)]/28 bg-[var(--critical)]/8 px-2 py-1 text-xs text-[var(--critical)] transition hover:bg-[var(--critical)]/12" onClick={() => onDelete(company)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
          {!companies.length ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-secondary)]">No companies found.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

