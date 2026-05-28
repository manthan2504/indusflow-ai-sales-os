"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";
import { useCompanies } from "@/hooks/use-companies";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRfqInbox } from "@/hooks/use-rfq-inbox";
import { useRFQs } from "@/hooks/use-rfqs";
import { useSettings } from "@/hooks/use-settings";
import { useVendors } from "@/hooks/use-vendors";

const PREFERENCES_KEY = "encon.settings.preferences";

const DEFAULT_PREFERENCES = {
  compact_dashboard: false,
  auto_refresh_inbox: true,
  highlight_ai_warnings: true,
  confirm_before_delete: true
};

const DEFAULT_PROFILE = {
  company_name: "",
  company_email: "",
  company_phone: "",
  accounts_email: ""
};

const DEFAULT_WORKFLOW_AUTOMATION = {
  quote_followup_enabled: true,
  quote_followup_days: 2,
  rfq_deadline_alert_enabled: true,
  rfq_deadline_alert_hours: 48,
  quotation_expiry_reminder_enabled: true,
  quotation_expiry_reminder_days: 3,
  manager_approval_enabled: true,
  manager_approval_threshold: 100000
};

const DEFAULT_DOCUMENT_PREFERENCES = {
  quotation_validity_days: 30,
  default_gst_treatment: "Registered Business - Regular",
  default_payment_terms: "As mutually agreed in the purchase order.",
  default_delivery_terms: "Ex-works / freight extra as applicable",
  default_delivery_weeks: 4,
  default_subject_prefix: "Quotation for",
  default_customer_note: "",
  default_commercial_notes: "",
  default_terms_and_conditions: "1. Validity - 30 days from date of quotation.\n2. Delivery - To be confirmed at order stage based on final scope.\n3. Payment - As mutually agreed in the purchase order.\n4. Freight - Extra as applicable."
};

const DEFAULT_TEMPLATE_FORM = {
  name: "",
  document_type: "quotation",
  subject: "",
  customer_note: "",
  commercial_notes: "",
  terms_and_conditions: "",
  payment_terms: "",
  delivery_terms: "",
  delivery_weeks: 4,
  shipping_charges: 0,
  adjustment_amount: 0,
  tds_amount: 0,
  tcs_amount: 0
};

const DEFAULT_ACCESS_FORM = {
  full_name: "",
  email: "",
  designation: "",
  phone: "",
  role: "sales_rep"
};

const ACCESS_ROLE_OPTIONS = [
  { value: "sales_rep", label: "Sales Rep" },
  { value: "manager", label: "Manager" },
  { value: "admin", label: "Admin" },
  { value: "accountant", label: "Accountant" }
];

const SETTINGS_TABS = [
  { id: "workspace", label: "Workspace" },
  { id: "access", label: "Access Control" }
];

function formatCount(value) {
  const count = Number(value ?? 0);
  return Number.isFinite(count) ? count.toLocaleString("en-IN") : "0";
}

function statusTone(ok, pending = false) {
  if (pending) return "border-amber-300/60 bg-amber-50 text-amber-800";
  if (ok) return "border-emerald-300/60 bg-emerald-50 text-emerald-800";
  return "border-rose-300/60 bg-rose-50 text-rose-800";
}

function loadStoredPreferences() {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) ?? "{}");
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function roleLabel(role) {
  return String(role ?? "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (value) => value.toUpperCase());
}

export default function SettingsPage() {
  usePageTitle("Settings | IndusFlow AI Sales OS");

  const { user } = useAuth();
  const vendorsApi = useVendors({ page: 1, limit: 100 });
  const companiesApi = useCompanies({ page: 1, limit: 1 });
  const rfqApi = useRFQs();
  const inboxApi = useRfqInbox();
  const settingsApi = useSettings();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [zohoSheetStatus, setZohoSheetStatus] = useState(null);
  const [zohoMailStatus, setZohoMailStatus] = useState(null);
  const [inboxDetections, setInboxDetections] = useState([]);
  const [rfqMeta, setRfqMeta] = useState({ total: 0 });
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [runningVendorAnalysis, setRunningVendorAnalysis] = useState(false);
  const [companyProfile, setCompanyProfile] = useState(DEFAULT_PROFILE);
  const [accessUsers, setAccessUsers] = useState([]);
  const [accessForm, setAccessForm] = useState(DEFAULT_ACCESS_FORM);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAccess, setSavingAccess] = useState(false);
  const [workflowAutomation, setWorkflowAutomation] = useState(DEFAULT_WORKFLOW_AUTOMATION);
  const [savingWorkflowAutomation, setSavingWorkflowAutomation] = useState(false);
  const [documentPreferences, setDocumentPreferences] = useState(DEFAULT_DOCUMENT_PREFERENCES);
  const [documentTemplates, setDocumentTemplates] = useState([]);
  const [templateForm, setTemplateForm] = useState(DEFAULT_TEMPLATE_FORM);
  const [savingDocumentPreferences, setSavingDocumentPreferences] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [activeTab, setActiveTab] = useState("workspace");
  const [updatingAccessUserId, setUpdatingAccessUserId] = useState(null);

  useEffect(() => {
    setPreferences(loadStoredPreferences());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  }, [preferences]);

  async function loadSettingsData({ silent = false } = {}) {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const [vendorsBody, companiesBody, rfqBody, detectedBody, sheetStatus, mailStatus] = await Promise.all([
        vendorsApi.list({ page: 1, limit: 100 }),
        companiesApi.list({ page: 1, limit: 1 }),
        rfqApi.fetchGlobal({ page: 1, limit: 1 }),
        inboxApi.detected(),
        vendorsApi.zohoSheetStatus(),
        inboxApi.zohoStatus()
      ]);
      if (user?.role !== "accountant") {
        const workspace = await settingsApi.getWorkspace();
        setCompanyProfile(workspace?.profile ?? DEFAULT_PROFILE);
        setAccessUsers(Array.isArray(workspace?.accessUsers) ? workspace.accessUsers : []);
        setWorkflowAutomation({ ...DEFAULT_WORKFLOW_AUTOMATION, ...(workspace?.workflowAutomation ?? {}) });
        setDocumentPreferences({ ...DEFAULT_DOCUMENT_PREFERENCES, ...(workspace?.documentPreferences ?? {}) });
        setDocumentTemplates(Array.isArray(workspace?.documentTemplates) ? workspace.documentTemplates : []);
      }
      setZohoSheetStatus(sheetStatus ?? null);
      setZohoMailStatus(mailStatus ?? null);
      setInboxDetections(Array.isArray(detectedBody) ? detectedBody : detectedBody?.items ?? detectedBody?.data ?? []);
      setRfqMeta({
        total: Number(rfqBody?.total ?? rfqBody?.meta?.total ?? 0)
      });
      return {
        vendorItems: vendorsBody?.data ?? vendorsApi.items,
        companyTotal: Number(companiesBody?.total ?? 0)
      };
    } catch (err) {
      toast.error(err?.message ?? "Failed to load settings");
      return null;
    } finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }

  useEffect(() => {
    void loadSettingsData();
  }, [user?.role]);

  const vendorItems = vendorsApi.items;
  const vendorAiCoverage = useMemo(() => {
    const total = vendorItems.length;
    const analyzed = vendorItems.filter((vendor) => vendor.ai_last_analyzed_at || vendor.ai_summary || vendor.ai_product_types || vendor.ai_brands).length;
    return {
      total,
      analyzed,
      percent: total ? Math.round((analyzed / total) * 100) : 0
    };
  }, [vendorItems]);

  const inboxSummary = useMemo(() => {
    const total = inboxDetections.length;
    const converted = inboxDetections.filter((item) => item.status === "converted" || item.status === "linked").length;
    const ignored = inboxDetections.filter((item) => item.status === "ignored").length;
    const highConfidence = inboxDetections.filter((item) => item.confidence_label === "high" && item.status === "detected").length;
    return { total, converted, ignored, highConfidence };
  }, [inboxDetections]);

  async function handleAnalyzeVendors() {
    setRunningVendorAnalysis(true);
    try {
      const result = await vendorsApi.analyzeAllVendors();
      const analyzed = Number(result?.analyzed ?? 0);
      const skipped = Number(result?.skipped ?? 0);
      const warnings = Array.isArray(result?.warnings) ? result.warnings.length : 0;
      const errors = Array.isArray(result?.errors) ? result.errors.length : 0;
      if (errors > 0) {
        toast.warning(`Vendor AI analysis completed with warnings: ${analyzed} analyzed, ${skipped} skipped, ${errors} errors`);
      } else if (warnings > 0) {
        toast.warning(`Vendor AI analysis completed: ${analyzed} analyzed, ${skipped} skipped, ${warnings} fallback warning${warnings === 1 ? "" : "s"}`);
      } else {
        toast.success(`Vendor AI analysis completed: ${analyzed} analyzed, ${skipped} skipped`);
      }
      await loadSettingsData({ silent: true });
    } catch (err) {
      toast.error(err?.message ?? "Failed to analyze vendors");
    } finally {
      setRunningVendorAnalysis(false);
    }
  }

  function updatePreference(key) {
    setPreferences((current) => ({
      ...current,
      [key]: !current[key]
    }));
  }

  async function handleSaveProfile() {
    setSavingProfile(true);
    try {
      const result = await settingsApi.updateWorkspaceProfile(companyProfile);
      setCompanyProfile(result?.profile ?? companyProfile);
      toast.success("Company profile saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to save company profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddAccessUser(e) {
    e.preventDefault();
    setSavingAccess(true);
    try {
      const result = await settingsApi.createAccessUser(accessForm);
      const created = result?.item;
      if (created) {
        setAccessUsers((current) => [...current, created].sort((a, b) => a.full_name.localeCompare(b.full_name)));
      }
      setAccessForm(DEFAULT_ACCESS_FORM);
      toast.success("Approved login access saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to add approved login");
    } finally {
      setSavingAccess(false);
    }
  }

  async function handleSaveWorkflowAutomation() {
    setSavingWorkflowAutomation(true);
    try {
      const result = await settingsApi.updateWorkflowAutomation(workflowAutomation);
      setWorkflowAutomation({ ...DEFAULT_WORKFLOW_AUTOMATION, ...(result?.workflowAutomation ?? workflowAutomation) });
      toast.success("Workflow automation saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to save workflow automation");
    } finally {
      setSavingWorkflowAutomation(false);
    }
  }

  async function handleSaveDocumentPreferences() {
    setSavingDocumentPreferences(true);
    try {
      const result = await settingsApi.updateDocumentPreferences(documentPreferences);
      setDocumentPreferences({ ...DEFAULT_DOCUMENT_PREFERENCES, ...(result?.documentPreferences ?? documentPreferences) });
      toast.success("Document preferences saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to save document preferences");
    } finally {
      setSavingDocumentPreferences(false);
    }
  }

  async function handleCreateTemplate(e) {
    e.preventDefault();
    setSavingTemplate(true);
    try {
      const result = await settingsApi.createDocumentTemplate(templateForm);
      if (result?.item) {
        setDocumentTemplates((current) => [...current, result.item].sort((a, b) => a.name.localeCompare(b.name)));
      }
      setTemplateForm(DEFAULT_TEMPLATE_FORM);
      toast.success("Document template saved");
    } catch (err) {
      toast.error(err?.message ?? "Failed to save template");
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleToggleAccessUser(item) {
    try {
      const result = await settingsApi.updateAccessUser(item.id, {
        can_login: !item.can_login,
        is_active: item.is_active
      });
      const updated = result?.item;
      if (updated) {
        setAccessUsers((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      }
      toast.success(updated?.can_login ? "Login enabled" : "Login disabled");
    } catch (err) {
      toast.error(err?.message ?? "Failed to update login access");
    }
  }

  async function handleChangeAccessUserRole(item, nextRole) {
    if (!nextRole || nextRole === item.role) return;

    setUpdatingAccessUserId(item.id);
    try {
      const result = await settingsApi.updateAccessUser(item.id, { role: nextRole });
      const updated = result?.item;
      if (updated) {
        setAccessUsers((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      }
      toast.success(`Role updated to ${roleLabel(updated?.role ?? nextRole)}`);
    } catch (err) {
      toast.error(err?.message ?? "Failed to update user role");
    } finally {
      setUpdatingAccessUserId(null);
    }
  }

  async function handleDeactivateAccessUser(item) {
    try {
      const result = await settingsApi.deactivateAccessUser(item.id);
      const updated = result?.item;
      if (updated) {
        setAccessUsers((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      }
      toast.success("Access entry archived");
    } catch (err) {
      toast.error(err?.message ?? "Failed to archive access entry");
    }
  }

  async function handleDeleteAccessUser(item) {
    const shouldDelete = window.confirm(`Delete access entry for ${item.email}? This will remove it from the approved login list.`);
    if (!shouldDelete) return;

    try {
      await settingsApi.deleteAccessUser(item.id);
      setAccessUsers((current) => current.filter((entry) => entry.id !== item.id));
      toast.success("Access entry deleted");
    } catch (err) {
      toast.error(err?.message ?? "Failed to delete access entry");
    }
  }

  if (loading) {
    return (
      <section className="space-y-4">
        <div className="panel p-4">
          <TableSkeleton columns={2} rows={8} />
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="panel p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Settings</h1>
            <p className="mt-2 max-w-3xl text-sm text-[var(--text-secondary)]">
              Use this workspace to monitor integrations, check data coverage, trigger vendor intelligence refresh, and keep day-to-day admin preferences in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadSettingsData({ silent: true })}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface)]"
              disabled={refreshing}
            >
              {refreshing ? "Refreshing..." : "Refresh Status"}
            </button>
            <button
              type="button"
              onClick={handleAnalyzeVendors}
              className="btn-ai px-4 py-2 text-sm font-medium"
              disabled={runningVendorAnalysis}
            >
              {runningVendorAnalysis ? "Analyzing Vendors..." : "Run Vendor AI Analysis"}
            </button>
          </div>
        </div>
        {user?.role !== "accountant" ? (
          <div className="mt-6 inline-flex flex-wrap items-center gap-2 rounded-[18px] border border-[var(--border)] bg-[color:color-mix(in_srgb,var(--surface)_92%,transparent)] p-1.5">
            {SETTINGS_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`group relative inline-flex items-center gap-2 rounded-[14px] border px-4 py-2.5 text-sm font-medium transition ${
                    active
                      ? "border-[color:color-mix(in_srgb,var(--accent)_34%,var(--border)_66%)] bg-[color:color-mix(in_srgb,var(--surface)_72%,var(--accent)_28%)] text-[var(--text-primary)] shadow-[0_8px_22px_color-mix(in_srgb,var(--accent)_12%,transparent)]"
                      : "border-transparent bg-transparent text-[var(--text-secondary)] hover:border-[var(--border)] hover:bg-[color:color-mix(in_srgb,var(--surface)_88%,transparent)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full transition ${
                      active
                        ? "bg-[var(--accent)] shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_14%,transparent)]"
                        : "bg-[color:color-mix(in_srgb,var(--text-secondary)_54%,transparent)] group-hover:bg-[var(--accent)]"
                    }`}
                  />
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="panel p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Vendors</p>
          <p className="mt-3 text-3xl font-semibold">{formatCount(vendorsApi.meta.total || vendorItems.length)}</p>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {vendorAiCoverage.analyzed}/{vendorAiCoverage.total} vendors have saved AI intelligence.
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Companies</p>
          <p className="mt-3 text-3xl font-semibold">{formatCount(companiesApi.meta.total)}</p>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Master customer records currently available in the workspace.</p>
        </div>
        <div className="panel p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">RFQs</p>
          <p className="mt-3 text-3xl font-semibold">{formatCount(rfqMeta.total)}</p>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Tracked RFQs available for quotation and recommendation workflows.</p>
        </div>
        <div className="panel p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Inbox Detections</p>
          <p className="mt-3 text-3xl font-semibold">{formatCount(inboxSummary.total)}</p>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {inboxSummary.highConfidence} high-confidence, {inboxSummary.converted} converted, {inboxSummary.ignored} ignored.
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
        <div className="space-y-6">
          {user?.role !== "accountant" ? (
            <>
              {activeTab === "workspace" ? (
              <div className="panel p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">Company Identity</h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">Store the company profile used for internal control and future document/access settings.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60"
                  >
                    {savingProfile ? "Saving..." : "Save Company Profile"}
                  </button>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Company name</span>
                    <input className="input-ui w-full px-3 py-2" value={companyProfile.company_name} onChange={(e) => setCompanyProfile((current) => ({ ...current, company_name: e.target.value }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">General email</span>
                    <input className="input-ui w-full px-3 py-2" type="email" value={companyProfile.company_email} onChange={(e) => setCompanyProfile((current) => ({ ...current, company_email: e.target.value }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">General phone</span>
                    <input className="input-ui w-full px-3 py-2" value={companyProfile.company_phone} onChange={(e) => setCompanyProfile((current) => ({ ...current, company_phone: e.target.value }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Accounts email</span>
                    <input className="input-ui w-full px-3 py-2" type="email" value={companyProfile.accounts_email} onChange={(e) => setCompanyProfile((current) => ({ ...current, accounts_email: e.target.value }))} />
                  </label>
                </div>
              </div>
              ) : null}

              {activeTab === "access" ? (
                <div className="space-y-6">
                  <div className="panel p-6">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <h2 className="text-lg font-semibold">Approved Login Access</h2>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Only emails listed here can create an account or sign in. Use role `accountant` for read-only invoice and purchase-order access.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm">
                        <p className="font-semibold text-[var(--text-primary)]">{accessUsers.length} users</p>
                        <p className="mt-1 text-[var(--text-secondary)]">{accessUsers.filter((item) => item.is_active && item.can_login).length} with active login</p>
                      </div>
                    </div>

                    <form onSubmit={handleAddAccessUser} className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                      <input className="input-ui px-3 py-2 text-sm" placeholder="Full name" value={accessForm.full_name} onChange={(e) => setAccessForm((current) => ({ ...current, full_name: e.target.value }))} required />
                      <input className="input-ui px-3 py-2 text-sm" type="email" placeholder="Email" value={accessForm.email} onChange={(e) => setAccessForm((current) => ({ ...current, email: e.target.value }))} required />
                      <select className="input-ui px-3 py-2 text-sm" value={accessForm.role} onChange={(e) => setAccessForm((current) => ({ ...current, role: e.target.value }))}>
                        {ACCESS_ROLE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <input className="input-ui px-3 py-2 text-sm" placeholder="Designation" value={accessForm.designation} onChange={(e) => setAccessForm((current) => ({ ...current, designation: e.target.value }))} />
                      <input className="input-ui px-3 py-2 text-sm" placeholder="Phone" value={accessForm.phone} onChange={(e) => setAccessForm((current) => ({ ...current, phone: e.target.value }))} />
                      <button type="submit" disabled={savingAccess} className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60">
                        {savingAccess ? "Saving..." : "Add Approved User"}
                      </button>
                    </form>
                  </div>

                  <div className="space-y-3">
                    {accessUsers.map((item) => {
                      const isUpdatingRole = updatingAccessUserId === item.id;
                      const statusLabel = item.is_active ? (item.can_login ? "Login enabled" : "Login paused") : "Inactive";
                      const statusClass = item.is_active
                        ? item.can_login
                          ? "border-emerald-300/60 bg-emerald-50 text-emerald-800"
                          : "border-amber-300/60 bg-amber-50 text-amber-800"
                        : "border-slate-300/60 bg-slate-100 text-slate-700";

                      return (
                        <div key={item.id} className="panel p-5">
                          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-semibold text-[var(--text-primary)]">{item.full_name}</h3>
                                <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass}`}>{statusLabel}</span>
                                <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                                  {item.registered ? "Registered" : "Pending registration"}
                                </span>
                              </div>
                              <p className="mt-2 text-sm text-[var(--text-secondary)]">{item.email}</p>
                              <div className="mt-3 flex flex-wrap items-end gap-3 text-xs">
                                <label className="flex min-w-[190px] flex-col gap-1.5 text-left">
                                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Role</span>
                                  <select
                                    className="input-ui min-h-[42px] rounded-xl px-3 py-2 text-sm"
                                    value={item.role || "sales_rep"}
                                    onChange={(e) => void handleChangeAccessUserRole(item, e.target.value)}
                                    disabled={isUpdatingRole}
                                  >
                                    {ACCESS_ROLE_OPTIONS.map((option) => (
                                      <option key={option.value} value={option.value}>
                                        {option.label}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <span className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[var(--text-secondary)]">
                                  Designation: {item.designation || "-"}
                                </span>
                                {isUpdatingRole ? (
                                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[var(--text-secondary)]">
                                    Saving role...
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2 xl:justify-end">
                              {item.is_active ? (
                                <button
                                  type="button"
                                  className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                                    item.can_login
                                      ? "border border-amber-300/60 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                      : "border border-emerald-300/60 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                  }`}
                                  onClick={() => handleToggleAccessUser(item)}
                                >
                                  {item.can_login ? "Pause Login" : "Enable Login"}
                                </button>
                              ) : null}
                              {item.is_active ? (
                                <button
                                  type="button"
                                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                                  onClick={() => handleDeactivateAccessUser(item)}
                                >
                                  Archive
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="rounded-xl border border-rose-300/60 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100"
                                onClick={() => handleDeleteAccessUser(item)}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {!accessUsers.length ? <p className="text-sm text-[var(--text-secondary)]">No approved users added yet.</p> : null}
                  </div>
                </div>
              ) : null}

              {activeTab === "workspace" ? (
              <div className="panel p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">Workflow Automation</h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">Turn the workspace into an operator: create quote follow-ups automatically, alert on RFQs with no quote, and enforce manager approvals above a threshold.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveWorkflowAutomation}
                    disabled={savingWorkflowAutomation}
                    className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60"
                  >
                    {savingWorkflowAutomation ? "Saving..." : "Save Workflow Rules"}
                  </button>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <label className="rounded-xl border border-[var(--border)] p-4 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold">Auto-create quote follow-up</p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">Create a pending follow-up as soon as a quotation is marked sent.</p>
                      </div>
                      <input type="checkbox" checked={workflowAutomation.quote_followup_enabled} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, quote_followup_enabled: e.target.checked }))} />
                    </div>
                    <div className="mt-3">
                      <span className="mb-1 block text-[var(--text-secondary)]">Follow-up due after (days)</span>
                      <input className="input-ui w-full px-3 py-2" type="number" min="1" max="30" value={workflowAutomation.quote_followup_days} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, quote_followup_days: Number(e.target.value || 1) }))} />
                    </div>
                  </label>

                  <label className="rounded-xl border border-[var(--border)] p-4 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold">RFQ deadline alert with no quotation</p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">Warn the owner when an RFQ is approaching deadline and still has zero quotations.</p>
                      </div>
                      <input type="checkbox" checked={workflowAutomation.rfq_deadline_alert_enabled} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, rfq_deadline_alert_enabled: e.target.checked }))} />
                    </div>
                    <div className="mt-3">
                      <span className="mb-1 block text-[var(--text-secondary)]">Alert window (hours)</span>
                      <input className="input-ui w-full px-3 py-2" type="number" min="1" max="168" value={workflowAutomation.rfq_deadline_alert_hours} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, rfq_deadline_alert_hours: Number(e.target.value || 1) }))} />
                    </div>
                  </label>

                  <label className="rounded-xl border border-[var(--border)] p-4 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold">Quotation expiry reminder</p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">Remind the owner when a sent quotation is nearing expiry and the customer has not replied.</p>
                      </div>
                      <input type="checkbox" checked={workflowAutomation.quotation_expiry_reminder_enabled} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, quotation_expiry_reminder_enabled: e.target.checked }))} />
                    </div>
                    <div className="mt-3">
                      <span className="mb-1 block text-[var(--text-secondary)]">Urgent reminder window (days)</span>
                      <input className="input-ui w-full px-3 py-2" type="number" min="1" max="30" value={workflowAutomation.quotation_expiry_reminder_days} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, quotation_expiry_reminder_days: Number(e.target.value || 1) }))} />
                    </div>
                  </label>

                  <label className="rounded-xl border border-[var(--border)] p-4 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold">Manager approval threshold</p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">Block quotation send until a manager or admin approves when total value crosses the threshold.</p>
                      </div>
                      <input type="checkbox" checked={workflowAutomation.manager_approval_enabled} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, manager_approval_enabled: e.target.checked }))} />
                    </div>
                    <div className="mt-3">
                      <span className="mb-1 block text-[var(--text-secondary)]">Approval threshold (INR)</span>
                      <input className="input-ui w-full px-3 py-2" type="number" min="0" step="1000" value={workflowAutomation.manager_approval_threshold} onChange={(e) => setWorkflowAutomation((current) => ({ ...current, manager_approval_threshold: Number(e.target.value || 0) }))} />
                    </div>
                  </label>
                </div>
              </div>
              ) : null}

              {activeTab === "workspace" ? (
              <div className="panel p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">Document Preferences</h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">Set the default commercial language and validity used whenever a fresh quotation is opened.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveDocumentPreferences}
                    disabled={savingDocumentPreferences}
                    className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60"
                  >
                    {savingDocumentPreferences ? "Saving..." : "Save Document Defaults"}
                  </button>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Quotation validity days</span>
                    <input className="input-ui w-full px-3 py-2" type="number" min="1" max="180" value={documentPreferences.quotation_validity_days} onChange={(e) => setDocumentPreferences((current) => ({ ...current, quotation_validity_days: Number(e.target.value || 30) }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default GST treatment</span>
                    <input className="input-ui w-full px-3 py-2" value={documentPreferences.default_gst_treatment} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_gst_treatment: e.target.value }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default payment terms</span>
                    <input className="input-ui w-full px-3 py-2" value={documentPreferences.default_payment_terms} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_payment_terms: e.target.value }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default delivery terms</span>
                    <input className="input-ui w-full px-3 py-2" value={documentPreferences.default_delivery_terms} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_delivery_terms: e.target.value }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default delivery weeks</span>
                    <input className="input-ui w-full px-3 py-2" type="number" min="0" max="999" value={documentPreferences.default_delivery_weeks} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_delivery_weeks: Number(e.target.value || 0) }))} />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default subject prefix</span>
                    <input className="input-ui w-full px-3 py-2" value={documentPreferences.default_subject_prefix} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_subject_prefix: e.target.value }))} />
                  </label>
                  <label className="text-sm md:col-span-2">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default customer note</span>
                    <textarea className="input-ui w-full px-3 py-2" rows={4} value={documentPreferences.default_customer_note} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_customer_note: e.target.value }))} />
                  </label>
                  <label className="text-sm md:col-span-2">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default commercial notes</span>
                    <textarea className="input-ui w-full px-3 py-2" rows={4} value={documentPreferences.default_commercial_notes} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_commercial_notes: e.target.value }))} />
                  </label>
                  <label className="text-sm md:col-span-2">
                    <span className="mb-1 block text-[var(--text-secondary)]">Default terms & conditions</span>
                    <textarea className="input-ui w-full px-3 py-2" rows={6} value={documentPreferences.default_terms_and_conditions} onChange={(e) => setDocumentPreferences((current) => ({ ...current, default_terms_and_conditions: e.target.value }))} />
                  </label>
                </div>
              </div>
              ) : null}

              {activeTab === "workspace" ? (
              <div className="panel p-6">
                <h2 className="text-lg font-semibold">Reusable Document Templates</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Create reusable quotation presets for common commercial scenarios so sales can apply them in one click.</p>
                <form onSubmit={handleCreateTemplate} className="mt-5 grid gap-4 md:grid-cols-2">
                  <input className="input-ui px-3 py-2 text-sm" placeholder="Template name" value={templateForm.name} onChange={(e) => setTemplateForm((current) => ({ ...current, name: e.target.value }))} required />
                  <select className="input-ui px-3 py-2 text-sm" value={templateForm.document_type} onChange={(e) => setTemplateForm((current) => ({ ...current, document_type: e.target.value }))}>
                    <option value="quotation">Quotation</option>
                    <option value="invoice">Invoice</option>
                  </select>
                  <input className="input-ui px-3 py-2 text-sm md:col-span-2" placeholder="Subject template" value={templateForm.subject} onChange={(e) => setTemplateForm((current) => ({ ...current, subject: e.target.value }))} />
                  <textarea className="input-ui px-3 py-2 text-sm md:col-span-2" rows={3} placeholder="Commercial notes template" value={templateForm.commercial_notes} onChange={(e) => setTemplateForm((current) => ({ ...current, commercial_notes: e.target.value }))} />
                  <textarea className="input-ui px-3 py-2 text-sm md:col-span-2" rows={4} placeholder="Terms & conditions template" value={templateForm.terms_and_conditions} onChange={(e) => setTemplateForm((current) => ({ ...current, terms_and_conditions: e.target.value }))} />
                  <input className="input-ui px-3 py-2 text-sm" placeholder="Payment terms" value={templateForm.payment_terms} onChange={(e) => setTemplateForm((current) => ({ ...current, payment_terms: e.target.value }))} />
                  <input className="input-ui px-3 py-2 text-sm" placeholder="Delivery terms" value={templateForm.delivery_terms} onChange={(e) => setTemplateForm((current) => ({ ...current, delivery_terms: e.target.value }))} />
                  <button type="submit" disabled={savingTemplate} className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60">
                    {savingTemplate ? "Saving..." : "Create Template"}
                  </button>
                </form>
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
                        <th className="px-2 py-2">Template</th>
                        <th className="px-2 py-2">Type</th>
                        <th className="px-2 py-2">Payment Terms</th>
                        <th className="px-2 py-2">Delivery Terms</th>
                      </tr>
                    </thead>
                    <tbody>
                      {documentTemplates.map((item) => (
                        <tr key={item.id} className="border-b border-[var(--border)] last:border-0">
                          <td className="px-2 py-3">{item.name}</td>
                          <td className="px-2 py-3">{item.document_type}</td>
                          <td className="px-2 py-3">{item.payment_terms || "-"}</td>
                          <td className="px-2 py-3">{item.delivery_terms || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!documentTemplates.length ? <p className="mt-3 text-sm text-[var(--text-secondary)]">No templates created yet.</p> : null}
                </div>
              </div>
              ) : null}
            </>
          ) : null}

          <div className="panel p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Integrations</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Current connection health for mail and vendor-source systems.</p>
              </div>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Mail Integration</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">Demo mail cards are shown by default. Production Zoho Mail can power RFQ scans, replies, and thread sync.</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusTone(Boolean(zohoMailStatus?.connected), !zohoMailStatus)}`}>
                    {zohoMailStatus?.connected ? "Connected" : "Not connected"}
                  </span>
                </div>
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Mail access</span>
                    <span>{zohoMailStatus?.connected ? "Granted" : "Missing"}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Scopes</span>
                    <span>{zohoMailStatus?.connected ? "Mail sync enabled" : "Reconnect required"}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Vendor Sheet Integration</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">Demo vendor sheet sync can populate structured vendor matching fields. Production Zoho sync is optional.</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusTone(Boolean(zohoSheetStatus?.connected && zohoSheetStatus?.has_sheet_scope), !zohoSheetStatus)}`}>
                    {zohoSheetStatus?.connected && zohoSheetStatus?.has_sheet_scope ? "Ready" : "Action needed"}
                  </span>
                </div>
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Connection</span>
                    <span>{zohoSheetStatus?.connected ? "Connected" : "Disconnected"}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Sheet access</span>
                    <span>{zohoSheetStatus?.has_sheet_scope ? "Granted" : "Missing"}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Workbook</span>
                    <span>{zohoSheetStatus?.workbook_name || "VendorList2"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="panel p-6">
            <h2 className="text-lg font-semibold">Data Quality</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Keep matching and AI recommendations strong by maintaining structured vendor intelligence.</p>
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Vendor AI Coverage</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">Saved AI product types, brands, and summaries available for recommendation reuse.</p>
                  </div>
                  <span className="text-sm font-semibold">{vendorAiCoverage.percent}%</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all"
                    style={{ width: `${vendorAiCoverage.percent}%` }}
                  />
                </div>
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  {vendorAiCoverage.analyzed} of {vendorAiCoverage.total} vendors already have reusable AI intelligence saved.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-[var(--border)] p-4">
                  <p className="text-sm font-semibold">Recommendation Readiness</p>
                  <p className="mt-2 text-2xl font-semibold">{formatCount(vendorAiCoverage.analyzed)}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Vendors with analyzed product/brand intelligence.</p>
                </div>
                <div className="rounded-xl border border-[var(--border)] p-4">
                  <p className="text-sm font-semibold">Inbox Conversion Load</p>
                  <p className="mt-2 text-2xl font-semibold">{formatCount(inboxSummary.highConfidence)}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">High-confidence inbox detections ready for review.</p>
                </div>
                <div className="rounded-xl border border-[var(--border)] p-4">
                  <p className="text-sm font-semibold">Demo Sync Readiness</p>
                  <p className="mt-2 text-2xl font-semibold">{zohoSheetStatus?.has_sheet_scope ? "Ready" : "Blocked"}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Vendor sheet can populate manual product types and brands on sync.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="panel p-6">
            <h2 className="text-lg font-semibold">Quick Admin Actions</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Shortcuts into the modules you’ll use most while maintaining the system.</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <Link href="/vendors" className="rounded-xl border border-[var(--border)] p-4 transition hover:bg-[var(--surface)]">
                <p className="text-sm font-semibold">Open Vendors</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Review vendor masters, run Zoho sync, and manage contact persons.</p>
              </Link>
              <Link href="/rfq-inbox" className="rounded-xl border border-[var(--border)] p-4 transition hover:bg-[var(--surface)]">
                <p className="text-sm font-semibold">Open RFQ Inbox</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Monitor detections, thread summaries, and reply-draft operations.</p>
              </Link>
              <Link href="/rfqs" className="rounded-xl border border-[var(--border)] p-4 transition hover:bg-[var(--surface)]">
                <p className="text-sm font-semibold">Open RFQs</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Manage RFQ pipeline, parse scope, and regenerate vendor recommendations.</p>
              </Link>
              <Link href="/companies" className="rounded-xl border border-[var(--border)] p-4 transition hover:bg-[var(--surface)]">
                <p className="text-sm font-semibold">Open Companies</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Maintain customer master records used across leads and RFQs.</p>
              </Link>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="panel p-6">
            <h2 className="text-lg font-semibold">Personal Preferences</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">These are local browser preferences for this workstation.</p>
            <div className="mt-5 space-y-3">
              {[
                ["compact_dashboard", "Prefer compact dashboard spacing", "Tightens information density for power-user review flows."],
                ["auto_refresh_inbox", "Auto-refresh RFQ inbox after actions", "Helpful if you frequently convert or ignore detections."],
                ["highlight_ai_warnings", "Highlight AI fallback warnings", "Keeps degraded AI runs more visible during review."],
                ["confirm_before_delete", "Confirm before delete/archive actions", "Safer default for master-data maintenance work."]
              ].map(([key, label, description]) => (
                <label key={key} className="flex items-start justify-between gap-4 rounded-xl border border-[var(--border)] p-4">
                  <div>
                    <p className="text-sm font-semibold">{label}</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updatePreference(key)}
                    className={`relative mt-1 h-6 w-11 rounded-full transition ${preferences[key] ? "bg-[var(--accent)]" : "bg-[var(--border)]"}`}
                    aria-pressed={preferences[key]}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${preferences[key] ? "left-[22px]" : "left-0.5"}`}
                    />
                  </button>
                </label>
              ))}
            </div>
          </div>

          <div className="panel p-6">
            <h2 className="text-lg font-semibold">How Settings Works</h2>
            <div className="mt-4 space-y-3 text-sm text-[var(--text-secondary)]">
              <p>
                Vendor recommendation quality now depends heavily on structured vendor fields such as manual product types, manual brands, and saved AI vendor intelligence.
              </p>
              <p>
                Demo vendor sync feeds product text into structured fields so imported sheet data becomes directly usable for recommendation matching instead of staying buried in raw notes.
              </p>
              <p>
                Workflow automation rules now persist to the backend, so notification windows, quote follow-up generation, and approval thresholds affect live quotation and RFQ behavior.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
