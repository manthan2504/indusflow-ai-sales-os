"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useVendors } from "@/hooks/use-vendors";
import { useVendorContacts } from "@/hooks/use-vendor-contacts";

const EMPTY_VENDOR = {
  vendor_name: "",
  display_name: "",
  email: "",
  phone: "",
  work_phone: "",
  mobile: "",
  website: "",
  billing_address: "",
  shipping_address: "",
  manual_product_types: "",
  manual_brands: "",
  manual_services: "",
  notes: ""
};

const EMPTY_CONTACT = {
  id: null,
  salutation: "Mr.",
  first_name: "",
  last_name: "",
  display_name: "",
  email: "",
  work_phone: "",
  mobile: "",
  is_primary: false
};

const EMPTY_ADDR = {
  line1: "",
  line2: "",
  city: "",
  state: "",
  pin: ""
};

function fullName(contact) {
  const first = String(contact.first_name ?? "").trim();
  const last = String(contact.last_name ?? "").trim();
  if (!first && !last) return "";
  return [contact.salutation, first, last].filter(Boolean).join(" ").trim();
}

function parseAddress(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return { ...EMPTY_ADDR };
  const parts = raw.split(",").map((item) => item.trim()).filter(Boolean);
  const pinCandidate = parts.find((item) => /^\d{6}$/.test(item));
  const pin = pinCandidate ?? "";
  const withoutPin = parts.filter((item) => item !== pinCandidate);
  return {
    line1: withoutPin[0] ?? "",
    line2: withoutPin.slice(1, -2).join(", "),
    city: withoutPin.length > 2 ? withoutPin[withoutPin.length - 2] : "",
    state: withoutPin.length > 1 ? withoutPin[withoutPin.length - 1] : "",
    pin
  };
}

function buildAddress(addr) {
  const parts = [
    String(addr.line1 ?? "").trim(),
    String(addr.line2 ?? "").trim(),
    String(addr.city ?? "").trim(),
    String(addr.state ?? "").trim(),
    String(addr.pin ?? "").trim()
  ].filter(Boolean);
  return parts.join(", ");
}

export default function VendorsPage() {
  usePageTitle("Vendors | IndusFlow AI Sales OS");
  const router = useRouter();
  const api = useVendors({ page: 1, limit: 50 });
  const contactsApi = useVendorContacts();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_VENDOR);
  const [billingAddr, setBillingAddr] = useState(EMPTY_ADDR);
  const [shippingAddr, setShippingAddr] = useState(EMPTY_ADDR);
  const [contacts, setContacts] = useState([{ ...EMPTY_CONTACT, is_primary: true }]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [zohoStatus, setZohoStatus] = useState(null);
  const [zohoLoading, setZohoLoading] = useState(true);
  const [zohoConnecting, setZohoConnecting] = useState(false);
  const [zohoSyncing, setZohoSyncing] = useState(false);
  const [zohoCallbackHandled, setZohoCallbackHandled] = useState(false);
  const [analyzingVendors, setAnalyzingVendors] = useState(false);

  async function loadZohoStatus() {
    setZohoLoading(true);
    try {
      const status = await api.zohoSheetStatus();
      setZohoStatus(status);
    } catch (err) {
      setZohoStatus(null);
      toast.error(err?.message ?? "Failed to load Zoho Sheet status");
    } finally {
      setZohoLoading(false);
    }
  }

  useEffect(() => {
    void api.list();
    void loadZohoStatus();
  }, []);

  useEffect(() => {
    if (zohoCallbackHandled || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const error = params.get("error");
    if (error && state === "vendor_sheet_sync") {
      setZohoCallbackHandled(true);
      toast.error("Zoho authorization was cancelled or failed");
      params.delete("error");
      params.delete("state");
      window.history.replaceState({}, "", `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`);
      return;
    }
    if (!code || state !== "vendor_sheet_sync") return;
    const handledKey = `zoho_oauth_handled:${state}:${code}`;
    if (window.sessionStorage.getItem(handledKey) === "1") {
      router.replace("/vendors");
      return;
    }
    window.sessionStorage.setItem(handledKey, "1");
    setZohoCallbackHandled(true);
    void (async () => {
      try {
        setZohoLoading(true);
        await api.zohoSheetCallback(code);
        toast.success("Zoho Workspace connected for vendor sheet sync");
        await loadZohoStatus();
        router.replace("/vendors");
      } catch (err) {
        toast.error(err?.message ?? "Failed to complete Zoho connection");
        setZohoLoading(false);
      }
    })();
  }, [api, router, zohoCallbackHandled]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return api.items;
    return api.items.filter((item) => [item.vendor_name, item.display_name, item.email].some((v) => String(v ?? "").toLowerCase().includes(q)));
  }, [api.items, search]);

  const zohoConnected = Boolean(zohoStatus?.connected);
  const zohoHasSheetScope = Boolean(zohoStatus?.has_sheet_scope);
  const workbookName = zohoStatus?.workbook_name || "VendorList2";
  const worksheetName = zohoStatus?.worksheet_name || "First worksheet";

  async function handleZohoConnect() {
    setZohoConnecting(true);
    try {
      const result = await api.zohoSheetConnectUrl();
      const url = result?.url;
      if (!url) throw new Error("Zoho connect URL was not returned");
      window.location.href = url;
    } catch (err) {
      toast.error(err?.message ?? "Failed to start Zoho connection");
      setZohoConnecting(false);
    }
  }

  async function handleZohoSync() {
    setZohoSyncing(true);
    try {
      const result = await api.syncFromZohoSheet({ workbook_name: workbookName });
      const created = Number(result?.created ?? 0);
      const updated = Number(result?.updated ?? 0);
      const skipped = Number(result?.skipped ?? 0);
      const errorCount = Array.isArray(result?.errors) ? result.errors.length : 0;
      if (errorCount > 0) {
        toast.warning(`Zoho vendor sync completed with warnings: ${created} created, ${updated} updated, ${skipped} skipped, ${errorCount} row issues`);
      } else {
        toast.success(`Zoho vendor sync completed: ${created} created, ${updated} updated, ${skipped} skipped`);
      }
      await api.list();
      await loadZohoStatus();
    } catch (err) {
      toast.error(err?.message ?? "Zoho vendor sync failed");
    } finally {
      setZohoSyncing(false);
    }
  }

  async function handleAnalyzeAllVendors() {
    setAnalyzingVendors(true);
    try {
      const result = await api.analyzeAllVendors();
      const analyzed = Number(result?.analyzed ?? 0);
      const skipped = Number(result?.skipped ?? 0);
      const errors = Array.isArray(result?.errors) ? result.errors.length : 0;
      const warnings = Array.isArray(result?.warnings) ? result.warnings.length : 0;
      if (errors > 0) {
        toast.warning(`Vendor AI analysis completed with warnings: ${analyzed} analyzed, ${skipped} skipped, ${errors} errors`);
      } else if (warnings > 0) {
        toast.warning(`Vendor AI analysis completed: ${analyzed} analyzed, ${skipped} skipped, ${warnings} fallback warning${warnings === 1 ? "" : "s"}`);
      } else {
        toast.success(`Vendor AI analysis completed: ${analyzed} analyzed, ${skipped} skipped`);
      }
      await api.list();
    } catch (err) {
      toast.error(err?.message ?? "Failed to analyze vendors");
    } finally {
      setAnalyzingVendors(false);
    }
  }

  function normalizeVendorPayload(payload) {
    const next = { ...payload };
    Object.keys(next).forEach((k) => {
      if (typeof next[k] === "string") {
        const trimmed = next[k].trim();
        next[k] = trimmed || null;
      }
    });
    if (!next.vendor_name) next.vendor_name = "";
    return next;
  }

  async function syncContacts(vendorId, nextContacts) {
    const existing = await contactsApi.list(vendorId);
    const existingByEmail = new Map((existing ?? []).filter((c) => c.email).map((c) => [String(c.email).toLowerCase(), c]));
    const incoming = nextContacts
      .map((c) => ({
        ...c,
        display_name: c.display_name?.trim() || fullName(c) || null,
        email: String(c.email ?? "").trim() || null,
        first_name: String(c.first_name ?? "").trim() || null,
        last_name: String(c.last_name ?? "").trim() || null,
        salutation: String(c.salutation ?? "").trim() || null,
        work_phone: String(c.work_phone ?? "").trim() || null,
        mobile: String(c.mobile ?? "").trim() || null,
        is_primary: Boolean(c.is_primary)
      }))
      .filter((c) => c.email || c.display_name || c.first_name || c.last_name || c.work_phone || c.mobile);

    const keepIds = new Set(incoming.map((c) => c.id).filter(Boolean));
    for (const current of existing ?? []) {
      if (current.is_active && current.id && !keepIds.has(current.id)) {
        await contactsApi.deactivate(vendorId, current.id);
      }
    }

    let primaryId = null;
    for (const c of incoming) {
      if (c.id) {
        await contactsApi.update(vendorId, c.id, c);
        if (c.is_primary) primaryId = c.id;
      } else {
        const matched = c.email ? existingByEmail.get(c.email.toLowerCase()) : null;
        if (matched?.id) {
          await contactsApi.update(vendorId, matched.id, { ...c, is_active: true });
          if (c.is_primary) primaryId = matched.id;
        } else {
          const created = await contactsApi.create(vendorId, c);
          if (c.is_primary) primaryId = created?.id ?? null;
        }
      }
    }
    if (primaryId) await contactsApi.setPrimary(vendorId, primaryId);
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Vendors</h1>
          <p className="text-sm text-[var(--text-secondary)]">Manage supplier masters and contact persons for purchasing.</p>
        </div>
        <button className="btn-primary px-4 py-2 text-sm" onClick={() => { setEditing(null); setForm(EMPTY_VENDOR); setBillingAddr(EMPTY_ADDR); setShippingAddr(EMPTY_ADDR); setContacts([{ ...EMPTY_CONTACT, is_primary: true }]); setOpen(true); }}>Add Vendor</button>
      </div>

      <div className="panel space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold">Demo Vendor Sheet Sync</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Sync demo vendors from the configured workbook <span className="font-medium text-[var(--text-primary)]">{workbookName}</span>. Production Zoho sync remains available when credentials are provided.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!zohoConnected || !zohoHasSheetScope ? (
              <button
                className="btn-secondary px-3 py-2 text-sm"
                disabled={zohoConnecting}
                onClick={handleZohoConnect}
              >
                {zohoConnecting ? "Connecting Demo Sync..." : zohoConnected ? "Reconnect Demo Sync" : "Connect Demo Workspace"}
              </button>
            ) : null}
            <button
              className="btn-primary px-3 py-2 text-sm"
              disabled={!zohoConnected || !zohoHasSheetScope || zohoLoading || zohoSyncing}
              onClick={handleZohoSync}
            >
              {zohoSyncing ? "Fetching Demo Vendors..." : "Sync Demo Vendors"}
            </button>
          </div>
        </div>

        <div className="grid gap-2 text-sm md:grid-cols-3">
          <div className="rounded-lg border border-[var(--border)] p-3">
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Connection</p>
            <p className="mt-1 font-medium">
              {zohoLoading ? "Checking..." : zohoConnected ? "Connected" : "Not connected"}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] p-3">
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Sheet access</p>
            <p className="mt-1 font-medium">
              {zohoLoading ? "Checking..." : zohoHasSheetScope ? "Granted" : "Reconnect required"}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] p-3">
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Worksheet</p>
            <p className="mt-1 font-medium">{worksheetName}</p>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          Sheet columns supported: Vendor Name, Products, Contact Details, Mail, Details, and Info (Website). Missing address fields stay blank during sync.
        </p>
      </div>

      <div className="panel space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold">AI Vendor Analysis</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Analyze stored vendors once and save reusable product types, brands, services, and AI summary for faster vendor matching later.
            </p>
          </div>
          <button
            className="btn-ai px-3 py-2 text-sm"
            disabled={analyzingVendors}
            onClick={handleAnalyzeAllVendors}
          >
            {analyzingVendors ? "Analyzing vendors..." : "AI Analyze Vendors"}
          </button>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Manual vendor inputs remain editable. AI analysis refreshes only the AI-generated vendor intelligence and does not overwrite manual product types, brands, services, or notes.
        </p>
      </div>

      <div className="panel p-4"><input className="input-ui w-full px-3 py-2" placeholder="Search vendors" value={search} onChange={(e) => setSearch(e.target.value)} /></div>

      {api.loading ? <TableSkeleton columns={5} /> : null}
      <div className="panel overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead><tr><th className="px-3 py-2 text-left">Vendor</th><th className="px-3 py-2 text-left">Email</th><th className="px-3 py-2 text-left">Primary Phone</th><th className="px-3 py-2 text-left">Contacts</th><th className="px-3 py-2 text-left">Action</th></tr></thead>
          <tbody>
            {filtered.map((v) => (
              <tr key={v.id} className="border-t border-[var(--border)]">
                <td className="px-3 py-3">
                  <Link href={`/vendors/${v.id}`} className="font-medium underline decoration-transparent underline-offset-2 transition hover:text-[var(--primary)] hover:decoration-current">
                    {v.display_name || v.vendor_name}
                  </Link>
                </td>
                <td className="px-3 py-3">{v.email || "-"}</td>
                <td className="px-3 py-3">{v.mobile || v.phone || "-"}</td>
                <td className="px-3 py-3">{v.contacts_count ?? 0}</td>
                <td className="px-3 py-3">
                  <div className="flex gap-2">
                    <button className="btn-secondary px-2 py-1 text-xs" onClick={async () => {
                      setEditing(v);
                      setForm({ ...EMPTY_VENDOR, ...v, vendor_name: v.vendor_name || "" });
                      setBillingAddr(parseAddress(v.billing_address));
                      setShippingAddr(parseAddress(v.shipping_address));
                      const rows = await contactsApi.list(v.id);
                      setContacts((rows ?? []).filter((c) => c.is_active).map((c, idx) => ({ ...EMPTY_CONTACT, ...c, is_primary: Boolean(c.is_primary) || idx === 0 })) || [{ ...EMPTY_CONTACT, is_primary: true }]);
                      setOpen(true);
                    }}>Edit</button>
                    <button className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={() => setConfirmDelete(v)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!api.loading && !filtered.length ? <p className="text-sm text-[var(--text-secondary)]">No vendors found.</p> : null}
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-3">
          <div className="panel mx-auto w-full max-w-5xl p-4">
            <h3 className="text-lg font-semibold">{editing ? "Edit Vendor" : "Add Vendor"}</h3>
            <form className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault();
              if (!form.vendor_name.trim()) { toast.error("Vendor name is required"); return; }
              setSubmitting(true);
              try {
                const payload = normalizeVendorPayload(form);
                payload.billing_address = buildAddress(billingAddr) || null;
                payload.shipping_address = buildAddress(shippingAddr) || null;
                const saved = editing ? await api.update(editing.id, payload) : await api.create(payload);
                await syncContacts(saved.id, contacts);
                toast.success(editing ? "Vendor updated" : "Vendor created");
                setOpen(false);
                await api.list();
              } catch (err) {
                toast.error(err?.message ?? "Failed to save vendor");
              } finally {
                setSubmitting(false);
              }
            }}>
              <input className="input-ui px-3 py-2" placeholder="Company Name *" value={form.vendor_name} onChange={(e) => setForm((p) => ({ ...p, vendor_name: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Display Name" value={form.display_name ?? ""} onChange={(e) => setForm((p) => ({ ...p, display_name: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Email Address" value={form.email ?? ""} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Phone" value={form.phone ?? ""} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Work Phone" value={form.work_phone ?? ""} onChange={(e) => setForm((p) => ({ ...p, work_phone: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Mobile" value={form.mobile ?? ""} onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Website" value={form.website ?? ""} onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))} />
              <div className="col-span-1 md:col-span-2">
                <label className="mb-1 block text-sm">Billing / registered address</label>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <input className="input-ui px-3 py-2" placeholder="Address line 1" value={billingAddr.line1} onChange={(e) => setBillingAddr((p) => ({ ...p, line1: e.target.value }))} />
                  <input className="input-ui px-3 py-2" placeholder="Address line 2" value={billingAddr.line2} onChange={(e) => setBillingAddr((p) => ({ ...p, line2: e.target.value }))} />
                  <input className="input-ui px-3 py-2" placeholder="City" value={billingAddr.city} onChange={(e) => setBillingAddr((p) => ({ ...p, city: e.target.value }))} />
                  <input className="input-ui px-3 py-2" placeholder="State" value={billingAddr.state} onChange={(e) => setBillingAddr((p) => ({ ...p, state: e.target.value }))} />
                  <input className="input-ui px-3 py-2 md:col-span-2" placeholder="PIN code" value={billingAddr.pin} onChange={(e) => setBillingAddr((p) => ({ ...p, pin: e.target.value }))} />
                </div>
              </div>
              <div className="col-span-1 md:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-sm">Delivery / plant address</label>
                  <button type="button" className="text-xs text-[var(--primary)] hover:underline" onClick={() => setShippingAddr({ ...billingAddr })}>
                    Copy same as billing address
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <input className="input-ui px-3 py-2" placeholder="Address line 1" value={shippingAddr.line1} onChange={(e) => setShippingAddr((p) => ({ ...p, line1: e.target.value }))} />
                  <input className="input-ui px-3 py-2" placeholder="Address line 2" value={shippingAddr.line2} onChange={(e) => setShippingAddr((p) => ({ ...p, line2: e.target.value }))} />
                  <input className="input-ui px-3 py-2" placeholder="City" value={shippingAddr.city} onChange={(e) => setShippingAddr((p) => ({ ...p, city: e.target.value }))} />
                  <input className="input-ui px-3 py-2" placeholder="State" value={shippingAddr.state} onChange={(e) => setShippingAddr((p) => ({ ...p, state: e.target.value }))} />
                  <input className="input-ui px-3 py-2 md:col-span-2" placeholder="PIN code" value={shippingAddr.pin} onChange={(e) => setShippingAddr((p) => ({ ...p, pin: e.target.value }))} />
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">Leave blank to use billing address for delivery</p>
              </div>

              <div className="rounded-lg border border-[var(--border)] p-3 text-xs text-[var(--text-secondary)] md:col-span-2">Primary Contact Persons</div>
              <div className="space-y-2 md:col-span-2">
                {contacts.map((c, idx) => (
                  <div key={c.id ?? idx} className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--border)] p-3 md:grid-cols-4">
                    <select className="input-ui px-2 py-2" value={c.salutation ?? "Mr."} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, salutation: e.target.value } : x))}><option>Mr.</option><option>Ms.</option><option>Mrs.</option><option>Dr.</option></select>
                    <input className="input-ui px-2 py-2" placeholder="First Name" value={c.first_name ?? ""} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, first_name: e.target.value } : x))} />
                    <input className="input-ui px-2 py-2" placeholder="Last Name" value={c.last_name ?? ""} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, last_name: e.target.value } : x))} />
                    <input className="input-ui px-2 py-2" placeholder="Display Name" value={c.display_name ?? ""} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, display_name: e.target.value } : x))} />
                    <input className="input-ui px-2 py-2" placeholder="Email" value={c.email ?? ""} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, email: e.target.value } : x))} />
                    <input className="input-ui px-2 py-2" placeholder="Work Phone" value={c.work_phone ?? ""} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, work_phone: e.target.value } : x))} />
                    <input className="input-ui px-2 py-2" placeholder="Mobile" value={c.mobile ?? ""} onChange={(e) => setContacts((p) => p.map((x, i) => i === idx ? { ...x, mobile: e.target.value } : x))} />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-xs"><input type="radio" checked={Boolean(c.is_primary)} onChange={() => setContacts((p) => p.map((x, i) => ({ ...x, is_primary: i === idx })))} />Primary</label>
                      <button type="button" className="text-xs text-[var(--critical)]" onClick={() => setContacts((p) => p.length > 1 ? p.filter((_, i) => i !== idx) : p)}>Remove</button>
                    </div>
                  </div>
                ))}
                <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setContacts((p) => [...p, { ...EMPTY_CONTACT, is_primary: !p.length }])}>Add Contact</button>
              </div>

              <div className="md:col-span-2 grid grid-cols-1 gap-3 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-sm">Manual Product Types</label>
                  <textarea
                    className="input-ui w-full px-3 py-2"
                    rows={4}
                    placeholder="sensor&#10;transmitter&#10;fastener"
                    value={form.manual_product_types ?? ""}
                    onChange={(e) => setForm((p) => ({ ...p, manual_product_types: e.target.value }))}
                  />
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">One per line. These are high-priority vendor matching signals.</p>
                </div>
                <div>
                  <label className="mb-1 block text-sm">Manual Brands</label>
                  <textarea
                    className="input-ui w-full px-3 py-2"
                    rows={4}
                    placeholder="Fluke&#10;GE&#10;Rigol"
                    value={form.manual_brands ?? ""}
                    onChange={(e) => setForm((p) => ({ ...p, manual_brands: e.target.value }))}
                  />
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">One per line. Add brands even if the website does not mention them clearly.</p>
                </div>
                <div>
                  <label className="mb-1 block text-sm">Manual Services</label>
                  <textarea
                    className="input-ui w-full px-3 py-2"
                    rows={4}
                    placeholder="calibration&#10;repair&#10;integration"
                    value={form.manual_services ?? ""}
                    onChange={(e) => setForm((p) => ({ ...p, manual_services: e.target.value }))}
                  />
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Optional support or capability keywords that help procurement matching.</p>
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-sm">Manual Notes / Other Details</label>
                <textarea
                  className="input-ui w-full px-3 py-2"
                  rows={4}
                  placeholder="Add what this vendor does, what they offer/sell, product categories, capabilities, certifications, and special strengths."
                  value={form.notes ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  This remains manually editable. AI analysis should not wash out the information you enter here.
                </p>
              </div>

              <div className="flex justify-end gap-2 md:col-span-2">
                <button type="button" className="btn-secondary px-3 py-2" onClick={() => setOpen(false)}>Cancel</button>
                <button disabled={submitting} className="btn-primary px-3 py-2">{submitting ? "Saving..." : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog open={Boolean(confirmDelete)} title={`Delete ${confirmDelete?.vendor_name}?`} message="This will permanently delete the vendor and related purchase orders." confirmLabel="Delete vendor" onClose={() => setConfirmDelete(null)} onConfirm={async () => {
        if (!confirmDelete) return;
        try { await api.remove(confirmDelete.id, { permanent: true }); toast.success("Vendor deleted"); setConfirmDelete(null); await api.list(); }
        catch (err) { toast.error(err?.message ?? "Failed to delete vendor"); }
      }} />
    </section>
  );
}




