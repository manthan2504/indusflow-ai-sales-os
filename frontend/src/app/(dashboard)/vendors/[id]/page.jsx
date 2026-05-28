"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/use-page-title";
import { useVendorContacts } from "@/hooks/use-vendor-contacts";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

function valueOrDash(value) {
  const text = String(value ?? "").trim();
  return text || "-";
}

function normalizeTextAreaValue(value) {
  return String(value ?? "").trim();
}

function normalizeNullableValue(value) {
  return String(value ?? "").trim() || null;
}

function stripSystemGeneratedBlocks(notes) {
  return String(notes ?? "")
    .replace(/\[AI Vendor Summary\][\s\S]*?\[\/AI Vendor Summary\]/gi, "")
    .replace(/\[Zoho Sheet Sync\][\s\S]*?\[\/Zoho Sheet Sync\]/gi, "")
    .replace(/^\[Zhtc\]\s*$/gim, "")
    .replace(/^pt:kPctZhtc\]\s*$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseInsightSections(text) {
  const labels = [
    "OVERVIEW:",
    "PRODUCT TYPES:",
    "BRANDS:",
    "SERVICES:",
    "PROCUREMENT FIT:",
    "GAPS:"
  ];
  const escaped = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "g");
  const parts = String(text ?? "").split(regex).filter(Boolean);
  const sections = [];
  const byTitle = new Map();
  for (let index = 0; index < parts.length; index += 2) {
    const title = String(parts[index] ?? "").trim();
    const body = String(parts[index + 1] ?? "").trim();
    if (!title || !body) continue;
    const normalizedTitle = title.replace(/:$/, "");
    const existing = byTitle.get(normalizedTitle);
    if (existing) {
      existing.body = `${existing.body}\n\n${body}`.trim();
      continue;
    }
    const section = {
      title: normalizedTitle,
      body
    };
    byTitle.set(normalizedTitle, section);
    sections.push(section);
  }
  return sections;
}

function splitFieldLines(value) {
  return String(value ?? "")
    .split(/\r?\n|[,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function VendorDetailsPage({ params }) {
  usePageTitle("Vendor Details | IndusFlow AI Sales OS");
  const routeParams = use(params);
  const entityId = routeParams?.id;
  const contactsApi = useVendorContacts();

  const [vendor, setVendor] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsText, setInsightsText] = useState("");
  const [insightsSource, setInsightsSource] = useState("");
  const [profileForm, setProfileForm] = useState({
    vendor_name: "",
    display_name: "",
    email: "",
    phone: "",
    work_phone: "",
    mobile: "",
    website: "",
    billing_address: "",
    shipping_address: ""
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [manualForm, setManualForm] = useState({
    manual_product_types: "",
    manual_brands: "",
    manual_services: "",
    notes: ""
  });
  const [manualSaving, setManualSaving] = useState(false);
  const insightSections = parseInsightSections(insightsText);
  const aiProductTypes = splitFieldLines(vendor?.ai_product_types);
  const aiBrands = splitFieldLines(vendor?.ai_brands);
  const aiServices = splitFieldLines(vendor?.ai_services);

  async function loadVendor(id, { silent = false } = {}) {
    if (!silent) setLoading(true);
    try {
      const data = await apiJson(`/api/vendors/${id}`, { token: getStoredToken() });
      const rows = await contactsApi.list(id);
      setVendor(data ?? null);
      setContacts((rows ?? []).filter((c) => c.is_active !== false));
      setInsightsText(String(data?.ai_summary ?? "").trim());
      setInsightsSource(String(data?.ai_summary ? "saved_vendor_intelligence" : ""));
      setProfileForm({
        vendor_name: String(data?.vendor_name ?? ""),
        display_name: String(data?.display_name ?? ""),
        email: String(data?.email ?? ""),
        phone: String(data?.phone ?? ""),
        work_phone: String(data?.work_phone ?? ""),
        mobile: String(data?.mobile ?? ""),
        website: String(data?.website ?? ""),
        billing_address: String(data?.billing_address ?? ""),
        shipping_address: String(data?.shipping_address ?? "")
      });
      setManualForm({
        manual_product_types: String(data?.manual_product_types ?? ""),
        manual_brands: String(data?.manual_brands ?? ""),
        manual_services: String(data?.manual_services ?? ""),
        notes: stripSystemGeneratedBlocks(data?.notes)
      });
      return data ?? null;
    } catch (err) {
      toast.error(err?.message ?? "Failed to load vendor");
      setVendor(null);
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    if (!entityId) return;
    const id = String(entityId);

    let alive = true;
    async function load() {
      const data = await apiJson(`/api/vendors/${id}`, { token: getStoredToken() });
      const rows = await contactsApi.list(id);
      if (!alive) return;
      setVendor(data ?? null);
      setContacts((rows ?? []).filter((c) => c.is_active !== false));
      setInsightsText(String(data?.ai_summary ?? "").trim());
      setInsightsSource(String(data?.ai_summary ? "saved_vendor_intelligence" : ""));
      setProfileForm({
        vendor_name: String(data?.vendor_name ?? ""),
        display_name: String(data?.display_name ?? ""),
        email: String(data?.email ?? ""),
        phone: String(data?.phone ?? ""),
        work_phone: String(data?.work_phone ?? ""),
        mobile: String(data?.mobile ?? ""),
        website: String(data?.website ?? ""),
        billing_address: String(data?.billing_address ?? ""),
        shipping_address: String(data?.shipping_address ?? "")
      });
      setManualForm({
        manual_product_types: String(data?.manual_product_types ?? ""),
        manual_brands: String(data?.manual_brands ?? ""),
        manual_services: String(data?.manual_services ?? ""),
        notes: stripSystemGeneratedBlocks(data?.notes)
      });
      setLoading(false);
    }

    void (async () => {
      setLoading(true);
      try {
        await load();
      } catch (err) {
        if (!alive) return;
        toast.error(err?.message ?? "Failed to load vendor");
        setVendor(null);
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [entityId]);

  if (loading) {
    return (
      <section className="space-y-4">
        <div className="panel p-4">
          <TableSkeleton columns={2} rows={6} />
        </div>
      </section>
    );
  }

  if (!vendor) {
    return (
      <section className="space-y-4">
        <div className="panel p-6 text-sm text-[var(--text-secondary)]">Vendor not found.</div>
      </section>
    );
  }

  async function handleGenerateInsights() {
    if (!vendor?.id) return;
    setInsightsLoading(true);
    try {
      const data = await apiJson(`/api/ai/vendors/${vendor.id}/insights`, {
        method: "POST",
        token: getStoredToken()
      });
      setInsightsText(String(data?.insights ?? "").trim());
      setInsightsSource(String(data?.source ?? ""));
      if (vendor?.id) {
        await loadVendor(String(vendor.id), { silent: true });
      }
      toast.success("AI vendor insights generated");
    } catch (err) {
      toast.error(err?.message ?? "Failed to generate AI insights");
    } finally {
      setInsightsLoading(false);
    }
  }

  async function handleSaveProfile() {
    if (!vendor?.id) return;
    setProfileSaving(true);
    try {
      const payload = {
        vendor_name: normalizeNullableValue(profileForm.vendor_name),
        display_name: normalizeNullableValue(profileForm.display_name),
        email: normalizeNullableValue(profileForm.email),
        phone: normalizeNullableValue(profileForm.phone),
        work_phone: normalizeNullableValue(profileForm.work_phone),
        mobile: normalizeNullableValue(profileForm.mobile),
        website: normalizeNullableValue(profileForm.website),
        billing_address: normalizeNullableValue(profileForm.billing_address),
        shipping_address: normalizeNullableValue(profileForm.shipping_address)
      };
      const updated = await apiJson(`/api/vendors/${vendor.id}`, {
        method: "PATCH",
        token: getStoredToken(),
        body: JSON.stringify(payload)
      });
      setVendor(updated ?? null);
      setProfileForm({
        vendor_name: String(updated?.vendor_name ?? ""),
        display_name: String(updated?.display_name ?? ""),
        email: String(updated?.email ?? ""),
        phone: String(updated?.phone ?? ""),
        work_phone: String(updated?.work_phone ?? ""),
        mobile: String(updated?.mobile ?? ""),
        website: String(updated?.website ?? ""),
        billing_address: String(updated?.billing_address ?? ""),
        shipping_address: String(updated?.shipping_address ?? "")
      });
      toast.success("Vendor profile saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to save vendor profile");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleSaveManualDetails() {
    if (!vendor?.id) return;
    setManualSaving(true);
    try {
      const payload = {
        manual_product_types: normalizeTextAreaValue(manualForm.manual_product_types) || null,
        manual_brands: normalizeTextAreaValue(manualForm.manual_brands) || null,
        manual_services: normalizeTextAreaValue(manualForm.manual_services) || null,
        notes: normalizeTextAreaValue(manualForm.notes) || null
      };
      const updated = await apiJson(`/api/vendors/${vendor.id}`, {
        method: "PATCH",
        token: getStoredToken(),
        body: JSON.stringify(payload)
      });
      setVendor(updated ?? null);
      setManualForm({
        manual_product_types: String(updated?.manual_product_types ?? ""),
        manual_brands: String(updated?.manual_brands ?? ""),
        manual_services: String(updated?.manual_services ?? ""),
        notes: stripSystemGeneratedBlocks(updated?.notes)
      });
      toast.success("Manual vendor details saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to save manual vendor details");
    } finally {
      setManualSaving(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{valueOrDash(vendor.display_name || vendor.vendor_name)}</h1>
          <p className="text-sm text-[var(--text-secondary)]">Complete vendor profile and contact information.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/vendors" className="btn-secondary px-3 py-2 text-sm">Back</Link>
          <Link href={`/purchase-orders/new?vendorId=${vendor.id}`} className="btn-primary px-3 py-2 text-sm">Create PO</Link>
        </div>
      </div>

      <div className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Vendor Info</h2>
          <button
            type="button"
            className="btn-ai px-3 py-2 text-sm"
            disabled={profileSaving}
            onClick={handleSaveProfile}
          >
            {profileSaving ? "Saving..." : "Save Vendor Info"}
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          These are manual master fields. Your edits stay as saved and Zoho sync will not overwrite them later.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Company Name</label>
            <input className="input-ui w-full px-3 py-2" value={profileForm.vendor_name} onChange={(e) => setProfileForm((prev) => ({ ...prev, vendor_name: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Display Name</label>
            <input className="input-ui w-full px-3 py-2" value={profileForm.display_name} onChange={(e) => setProfileForm((prev) => ({ ...prev, display_name: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Email</label>
            <input className="input-ui w-full px-3 py-2" value={profileForm.email} onChange={(e) => setProfileForm((prev) => ({ ...prev, email: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Phone</label>
            <input className="input-ui w-full px-3 py-2" value={profileForm.phone} onChange={(e) => setProfileForm((prev) => ({ ...prev, phone: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Work Phone</label>
            <input className="input-ui w-full px-3 py-2" value={profileForm.work_phone} onChange={(e) => setProfileForm((prev) => ({ ...prev, work_phone: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Mobile</label>
            <input className="input-ui w-full px-3 py-2" value={profileForm.mobile} onChange={(e) => setProfileForm((prev) => ({ ...prev, mobile: e.target.value }))} />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Website</label>
            <input className="input-ui w-full px-3 py-2" placeholder="https://example.com" value={profileForm.website} onChange={(e) => setProfileForm((prev) => ({ ...prev, website: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Billing / Registered Address</label>
            <textarea className="input-ui w-full px-3 py-2" rows={5} value={profileForm.billing_address} onChange={(e) => setProfileForm((prev) => ({ ...prev, billing_address: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Delivery / Plant Address</label>
            <textarea className="input-ui w-full px-3 py-2" rows={5} value={profileForm.shipping_address} onChange={(e) => setProfileForm((prev) => ({ ...prev, shipping_address: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="panel p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Primary Contact Persons</h2>
        {contacts.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Email</th>
                  <th className="px-3 py-2 text-left">Work Phone</th>
                  <th className="px-3 py-2 text-left">Mobile</th>
                  <th className="px-3 py-2 text-left">Primary</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => {
                  const name = [c.salutation, c.first_name, c.last_name].filter(Boolean).join(" ").trim() || c.display_name || "-";
                  return (
                    <tr key={c.id} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2">{name}</td>
                      <td className="px-3 py-2">{valueOrDash(c.email)}</td>
                      <td className="px-3 py-2">{valueOrDash(c.work_phone)}</td>
                      <td className="px-3 py-2">{valueOrDash(c.mobile)}</td>
                      <td className="px-3 py-2">{c.is_primary ? "Yes" : "No"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--text-secondary)]">No contacts added yet.</p>
        )}
      </div>

      <div className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Manual Matching Intelligence</h2>
          <button
            type="button"
            className="btn-primary px-3 py-2 text-sm"
            disabled={manualSaving}
            onClick={handleSaveManualDetails}
          >
            {manualSaving ? "Saving..." : "Save Manual Details"}
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          Add manual product types, brands, services, and other details here. AI analysis is saved separately and will not overwrite these fields.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Manual Product Types</label>
            <textarea
              className="input-ui w-full px-3 py-2"
              rows={5}
              placeholder="sensor&#10;transmitter&#10;fastener"
              value={manualForm.manual_product_types}
              onChange={(e) => setManualForm((prev) => ({ ...prev, manual_product_types: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Manual Brands</label>
            <textarea
              className="input-ui w-full px-3 py-2"
              rows={5}
              placeholder="Fluke&#10;GE&#10;Rigol"
              value={manualForm.manual_brands}
              onChange={(e) => setManualForm((prev) => ({ ...prev, manual_brands: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Manual Services</label>
            <textarea
              className="input-ui w-full px-3 py-2"
              rows={5}
              placeholder="calibration&#10;repair&#10;integration"
              value={manualForm.manual_services}
              onChange={(e) => setManualForm((prev) => ({ ...prev, manual_services: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Manual Notes / Other Details</label>
            <textarea
              className="input-ui w-full px-3 py-2"
              rows={5}
              placeholder="Add anything important that is not clearly visible on the website."
              value={manualForm.notes}
              onChange={(e) => setManualForm((prev) => ({ ...prev, notes: e.target.value }))}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">AI Product Types</h2>
          <p className="mt-3 whitespace-pre-line text-sm">{aiProductTypes.length ? aiProductTypes.join("\n") : "-"}</p>
        </div>
        <div className="panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">AI Brands</h2>
          <p className="mt-3 whitespace-pre-line text-sm">{aiBrands.length ? aiBrands.join("\n") : "-"}</p>
        </div>
        <div className="panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">AI Services</h2>
          <p className="mt-3 whitespace-pre-line text-sm">{aiServices.length ? aiServices.join("\n") : "-"}</p>
        </div>
        <div className="panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Last AI Analysis</h2>
          <p className="mt-3 text-sm">{valueOrDash(vendor.ai_last_analyzed_at ? new Date(vendor.ai_last_analyzed_at).toLocaleString() : "")}</p>
        </div>
      </div>

      <div className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">AI Vendor Insights</h2>
          <button
            type="button"
            className="btn-primary px-3 py-2 text-sm"
            disabled={insightsLoading}
            onClick={handleGenerateInsights}
          >
            {insightsLoading ? "Analyzing..." : "Get AI Info"}
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          Uses saved Other Details{vendor.website ? " + website content" : ""} to generate procurement-focused insights.
        </p>
        {insightsSource ? (
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Source used: {insightsSource === "saved_vendor_intelligence" ? "Saved Vendor Intelligence" : insightsSource === "other_details+website" ? "Other details + Website" : "Other details only"}
          </p>
        ) : null}
        {insightsText ? (
          <div className="mt-3 space-y-3">
            {insightSections.length ? insightSections.map((section, index) => (
              <div key={`${section.title}-${index}`} className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{section.title}</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6">{section.body}</p>
              </div>
            )) : (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
                <p className="whitespace-pre-line text-sm leading-6">{insightsText}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--text-secondary)]">Click "Get AI Info" to generate vendor analysis.</p>
        )}
      </div>
    </section>
  );
}

