"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CompanyForm } from "@/components/companies/company-form";
import { CompanyTable } from "@/components/companies/company-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { useCompanies } from "@/hooks/use-companies";
import { useCompanyContacts } from "@/hooks/use-company-contacts";
import { toast } from "sonner";

export default function CompaniesPage() {
  usePageTitle("Companies | IndusFlow AI Sales OS");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("company_name");
  const [sortDir, setSortDir] = useState("asc");
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmArchiveCompany, setConfirmArchiveCompany] = useState(null);
  const [confirmDeleteCompany, setConfirmDeleteCompany] = useState(null);
  const [editingContacts, setEditingContacts] = useState([]);

  const initialParams = useMemo(() => ({ page: 1, limit: 50 }), []);
  const { items, loading, error, list, create, update, remove } = useCompanies(initialParams);
  const contactsApi = useCompanyContacts();

  async function syncCompanyContacts(companyId, nextContacts) {
    const byEmail = (rows) =>
      new Map(
        (rows ?? [])
          .filter((item) => item.email)
          .map((item) => [String(item.email).trim().toLowerCase(), item])
      );

    let existing = await contactsApi.list(companyId);
    let existingByEmail = byEmail(existing);
    const activeExisting = (existing ?? []).filter((item) => item.is_active);

    const seenEmails = new Set();
    for (const contact of nextContacts ?? []) {
      const emailKey = String(contact.email ?? "").trim().toLowerCase();
      if (!emailKey) continue;
      if (seenEmails.has(emailKey)) {
        throw new Error(`Duplicate contact email in form: ${contact.email}`);
      }
      seenEmails.add(emailKey);
    }
    const keptIds = new Set((nextContacts ?? []).map((contact) => contact.id).filter(Boolean));
    for (const current of activeExisting) {
      const currentEmail = String(current.email ?? "").trim().toLowerCase();
      const keepById = current.id && keptIds.has(current.id);
      const keepByEmail = currentEmail && seenEmails.has(currentEmail);
      if (!keepById && !keepByEmail) {
        await contactsApi.deactivate(companyId, current.id);
      }
    }

    let primaryId = null;
    for (const contact of nextContacts ?? []) {
      if (contact.id) {
        await contactsApi.update(companyId, contact.id, {
          name: contact.name,
          designation: contact.designation,
          email: contact.email,
          phone: contact.phone,
          is_primary: contact.is_primary
        });
        if (contact.is_primary) primaryId = contact.id;
      } else {
        const emailKey = String(contact.email ?? "").trim().toLowerCase();
        const matched = existingByEmail.get(emailKey);
        if (matched?.id) {
          await contactsApi.update(companyId, matched.id, {
            name: contact.name,
            designation: contact.designation,
            email: contact.email,
            phone: contact.phone,
            is_primary: contact.is_primary,
            is_active: true
          });
          if (contact.is_primary) primaryId = matched.id;
        } else {
          try {
            const created = await contactsApi.create(companyId, {
              name: contact.name,
              designation: contact.designation,
              email: contact.email,
              phone: contact.phone,
              is_primary: contact.is_primary
            });
            if (contact.is_primary) primaryId = created?.id ?? null;
          } catch (err) {
            if (err?.status === 409) {
              existing = await contactsApi.list(companyId);
              existingByEmail = byEmail(existing);
              const retryMatched = existingByEmail.get(emailKey);
              if (retryMatched?.id) {
                await contactsApi.update(companyId, retryMatched.id, {
                  name: contact.name,
                  designation: contact.designation,
                  email: contact.email,
                  phone: contact.phone,
                  is_primary: contact.is_primary,
                  is_active: true
                });
                if (contact.is_primary) primaryId = retryMatched.id;
                continue;
              }
            }
            throw err;
          }
        }
      }
    }

    if (primaryId) {
      await contactsApi.setPrimary(companyId, primaryId);
    }
  }

  useEffect(() => {
    void list(initialParams).catch(() => {});
  }, [list, initialParams]);

  const refreshCompanies = useCallback(async () => {
    await list(initialParams);
  }, [initialParams, list]);

  useRefreshOnReturn(refreshCompanies);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const base = query
      ? items.filter((item) =>
          [item.company_name, item.industry, item.city].some((value) =>
            String(value ?? "").toLowerCase().includes(query)
          )
        )
      : items;
    const sorted = [...base].sort((a, b) => {
      const av = String(a[sortBy] ?? "").toLowerCase();
      const bv = String(b[sortBy] ?? "").toLowerCase();
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [items, search, sortBy, sortDir]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="page-kicker">Accounts</p>
          <h1 className="mt-2 text-[1.75rem] font-medium tracking-[-0.03em] text-[var(--text-strong)]">Companies</h1>
          <p className="text-sm text-[var(--text-secondary)]">Manage industrial accounts and related pipeline.</p>
        </div>
        <button
          className="btn-primary px-4 py-2 text-sm font-medium"
          onClick={() => {
            setEditing(null);
            setEditingContacts([]);
            setOpen(true);
          }}
        >
          Add Company
        </button>
      </div>

      <div className="panel p-4">
        <input
          placeholder="Search companies"
          className="input-ui w-full px-3 py-2 text-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error ? <p className="text-sm text-[var(--critical)]">{error}</p> : null}
      {loading ? <TableSkeleton columns={4} /> : null}
      {!loading && !filtered.length ? <div className="panel p-8 text-center"><p className="text-lg font-semibold">No companies yet</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Start by adding your first customer or prospect</p><button className="btn-primary mt-3 px-3 py-2 text-sm" onClick={() => { setEditing(null); setEditingContacts([]); setOpen(true); }}>Add company</button></div> : null}
      <CompanyTable
        companies={filtered}
        sortBy={sortBy}
        sortDir={sortDir}
        onSort={(key) => {
          if (sortBy === key) {
            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
          } else {
            setSortBy(key);
            setSortDir("asc");
          }
        }}
        onEdit={(company) => {
          setEditing(company);
          void contactsApi.list(company.id).then((data) => setEditingContacts((data ?? []).filter((item) => item.is_active))).catch(() => setEditingContacts([]));
          setOpen(true);
        }}
        onArchive={async (company) => {
          setConfirmArchiveCompany(company);
        }}
        onDelete={async (company) => {
          setConfirmDeleteCompany(company);
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmArchiveCompany)}
        title={`Archive ${confirmArchiveCompany?.company_name}?`}
        message="This company will be hidden from active company views, while its history stays available in the database."
        confirmLabel="Archive company"
        onClose={() => setConfirmArchiveCompany(null)}
        onConfirm={async () => {
          if (!confirmArchiveCompany) return;
          try {
            await remove(confirmArchiveCompany.id);
            toast.success("Company archived");
            setConfirmArchiveCompany(null);
            await list();
          } catch (err) {
            toast.error(err?.message ?? "Failed to archive company");
          }
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmDeleteCompany)}
        title={`Delete ${confirmDeleteCompany?.company_name}?`}
        message="This will permanently delete the company record. This cannot be undone."
        confirmLabel="Delete company"
        onClose={() => setConfirmDeleteCompany(null)}
        onConfirm={async () => {
          if (!confirmDeleteCompany) return;
          try {
            await remove(confirmDeleteCompany.id, { permanent: true });
            toast.success("Company deleted");
            setConfirmDeleteCompany(null);
            await list();
          } catch (err) {
            toast.error(err?.message ?? "Failed to delete company");
          }
        }}
      />

      <CompanyForm
        open={open}
        initialValue={editing}
        initialContacts={editingContacts}
        submitting={submitting}
        onClose={() => {
          setOpen(false);
          setEditingContacts([]);
        }}
        onSubmit={async ({ company, contacts }) => {
          setSubmitting(true);
          try {
            if (editing?.id) {
              await update(editing.id, company);
              await syncCompanyContacts(editing.id, contacts);
              toast.success("Changes saved");
            } else {
              const created = await create(company);
              if (created?.id && contacts?.length) {
                await syncCompanyContacts(created.id, contacts);
              }
              toast.success("Company created");
            }
            setOpen(false);
            setEditingContacts([]);
            await list();
          } catch (err) {
            toast.error(err?.message ?? "Failed to save company");
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </section>
  );
}
