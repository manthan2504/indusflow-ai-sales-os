"use client";

import { useEffect, useState } from "react";

const EMPTY = {
  company_name: "",
  industry: "",
  company_type: "",
  city: "",
  contact_person: "",
  phone: "",
  email: "",
  company_domain: "",
  website: "",
  billing_address: "",
  delivery_address: "",
  notes: ""
};

const EMPTY_ADDR = {
  line1: "",
  line2: "",
  city: "",
  state: "",
  pin: ""
};

const EMPTY_CONTACT = {
  id: null,
  name: "",
  designation: "",
  email: "",
  phone: "",
  is_primary: false
};

const NULLABLE_FIELDS = new Set([
  "industry",
  "company_type",
  "city",
  "contact_person",
  "phone",
  "email",
  "company_domain",
  "website",
  "billing_address",
  "delivery_address",
  "notes"
]);

function toFormState(initialValue) {
  const merged = { ...EMPTY, ...(initialValue ?? {}) };
  return Object.fromEntries(
    Object.entries(merged).map(([key, value]) => {
      if (value === null || value === undefined) {
        return [key, ""];
      }
      return [key, value];
    })
  );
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

function normalizePayload(raw) {
  const payload = { ...raw };
  Object.keys(payload).forEach((key) => {
    if (payload[key] === null || payload[key] === undefined) {
      payload[key] = NULLABLE_FIELDS.has(key) ? null : undefined;
      return;
    }
    if (typeof payload[key] === "string") {
      const trimmed = payload[key].trim();
      if (!trimmed) {
        payload[key] = NULLABLE_FIELDS.has(key) ? null : undefined;
      } else {
        payload[key] = trimmed;
      }
    }
  });
  return payload;
}

function normalizeContacts(contacts) {
  const compact = (contacts ?? [])
    .map((contact) => ({
      id: contact.id ?? null,
      name: String(contact.name ?? "").trim(),
      designation: String(contact.designation ?? "").trim() || null,
      email: String(contact.email ?? "").trim(),
      phone: String(contact.phone ?? "").trim() || null,
      is_primary: Boolean(contact.is_primary)
    }))
    .filter((contact) => contact.name || contact.email || contact.phone || contact.designation);

  if (!compact.length) return [];
  if (!compact.some((contact) => contact.is_primary)) {
    compact[0].is_primary = true;
  }
  return compact;
}

export function CompanyForm({ open, initialValue, initialContacts = [], onClose, onSubmit, submitting }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [contacts, setContacts] = useState([EMPTY_CONTACT]);
  const [contactErrors, setContactErrors] = useState({});
  const [billingAddr, setBillingAddr] = useState(EMPTY_ADDR);
  const [deliveryAddr, setDeliveryAddr] = useState(EMPTY_ADDR);

  useEffect(() => {
    setForm(toFormState(initialValue));
    setBillingAddr(parseAddress(initialValue?.billing_address));
    setDeliveryAddr(parseAddress(initialValue?.delivery_address));
    setErrors({});
  }, [initialValue]);

  useEffect(() => {
    if (initialContacts.length) {
      setContacts(
        initialContacts.map((contact, index) => ({
          id: contact.id ?? null,
          name: contact.name ?? "",
          designation: contact.designation ?? "",
          email: contact.email ?? "",
          phone: contact.phone ?? "",
          is_primary: Boolean(contact.is_primary) || index === 0
        }))
      );
      return;
    }
    setContacts([{
      ...EMPTY_CONTACT,
      name: initialValue?.contact_person ?? "",
      phone: initialValue?.phone ?? "",
      email: initialValue?.email ?? "",
      is_primary: true
    }]);
  }, [initialContacts, initialValue]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/35 p-2 backdrop-blur-sm sm:p-4">
      <div className="panel mx-auto my-2 w-full max-w-4xl sm:my-4">
        <div className="p-4 sm:p-6">
        <h3 className="text-lg font-semibold">{initialValue?.id ? "Edit Company" : "Add Company"}</h3>
        <form
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.company_name.trim()) {
              setErrors({ company_name: "Company name is required" });
              return;
            }
            const nextContacts = normalizeContacts(contacts);
            const nextContactErrors = {};
            nextContacts.forEach((contact, index) => {
              if (!contact.name) nextContactErrors[`name_${index}`] = "Name is required";
              if (!contact.email) nextContactErrors[`email_${index}`] = "Email is required";
            });
            setContactErrors(nextContactErrors);
            if (Object.keys(nextContactErrors).length) return;
            const primary = nextContacts.find((item) => item.is_primary) ?? null;
            const companyPayload = normalizePayload({
              ...form,
              billing_address: buildAddress(billingAddr),
              delivery_address: buildAddress(deliveryAddr),
              contact_person: primary?.name ?? null,
              phone: primary?.phone ?? null,
              email: primary?.email ?? null
            });
            onSubmit({
              company: companyPayload,
              contacts: nextContacts
            });
          }}
        >
          <div>
            <label className="mb-1 block text-sm">Company name <span className="text-[var(--critical)]">*</span></label>
            <input className={`input-ui w-full px-3 py-2 ${errors.company_name ? "input-error" : ""}`} value={form.company_name} onBlur={() => setErrors((prev) => ({ ...prev, company_name: form.company_name.trim() ? "" : "Company name is required" }))} onChange={(e) => setForm((p) => ({ ...p, company_name: e.target.value }))} />
            {errors.company_name ? <p className="mt-1 text-xs text-[var(--critical)]">{errors.company_name}</p> : null}
          </div>
          <input className="input-ui px-3 py-2" placeholder="Industry" value={form.industry} onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))} />
          <input className="input-ui px-3 py-2" placeholder="Type" value={form.company_type} onChange={(e) => setForm((p) => ({ ...p, company_type: e.target.value }))} />
          <input className="input-ui px-3 py-2" placeholder="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
          <input className="input-ui px-3 py-2" placeholder="Company domain (e.g. skoda-vw.co.in)" value={form.company_domain} onChange={(e) => setForm((p) => ({ ...p, company_domain: e.target.value }))} />
          <input className="input-ui px-3 py-2" placeholder="Website (https://...)" value={form.website} onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))} />
          <div className="col-span-1 rounded-lg border border-[var(--border)] p-3 text-xs text-[var(--text-secondary)] md:col-span-2">
            Multiple contacts can be added below. Mark one as primary for default communication.
          </div>
          <div className="col-span-1 space-y-3 md:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Company Contacts</label>
              <button
                type="button"
                className="btn-secondary px-2 py-1 text-xs"
                onClick={() => setContacts((prev) => [...prev, { ...EMPTY_CONTACT, is_primary: !prev.length }])}
              >
                Add contact
              </button>
            </div>
            {contacts.map((contact, index) => (
              <div key={contact.id ?? `new-${index}`} className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--border)] p-3 md:grid-cols-2">
                <input className={`input-ui px-3 py-2 ${contactErrors[`name_${index}`] ? "input-error" : ""}`} placeholder="Name *" value={contact.name} onChange={(e) => setContacts((prev) => prev.map((item, i) => i === index ? { ...item, name: e.target.value } : item))} />
                <input className="input-ui px-3 py-2" placeholder="Designation" value={contact.designation} onChange={(e) => setContacts((prev) => prev.map((item, i) => i === index ? { ...item, designation: e.target.value } : item))} />
                <input className={`input-ui px-3 py-2 ${contactErrors[`email_${index}`] ? "input-error" : ""}`} placeholder="Email *" value={contact.email} onChange={(e) => setContacts((prev) => prev.map((item, i) => i === index ? { ...item, email: e.target.value } : item))} />
                <input className="input-ui px-3 py-2" placeholder="Phone" value={contact.phone} onChange={(e) => setContacts((prev) => prev.map((item, i) => i === index ? { ...item, phone: e.target.value } : item))} />
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input type="radio" name="primary_contact" checked={contact.is_primary} onChange={() => setContacts((prev) => prev.map((item, i) => ({ ...item, is_primary: i === index })))} />
                  Primary contact
                </label>
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="rounded-md border border-[var(--critical)]/50 px-2 py-1 text-xs text-[var(--critical)] disabled:opacity-50"
                    disabled={contacts.length === 1}
                    onClick={() => {
                      setContacts((prev) => {
                        const filtered = prev.filter((_, i) => i !== index);
                        if (!filtered.some((item) => item.is_primary) && filtered.length) {
                          filtered[0] = { ...filtered[0], is_primary: true };
                        }
                        return filtered;
                      });
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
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
              <button
                type="button"
                className="text-xs text-[var(--primary)] hover:underline"
                onClick={() => setDeliveryAddr({ ...billingAddr })}
              >
                Copy same as billing address
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <input className="input-ui px-3 py-2" placeholder="Address line 1" value={deliveryAddr.line1} onChange={(e) => setDeliveryAddr((p) => ({ ...p, line1: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="Address line 2" value={deliveryAddr.line2} onChange={(e) => setDeliveryAddr((p) => ({ ...p, line2: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="City" value={deliveryAddr.city} onChange={(e) => setDeliveryAddr((p) => ({ ...p, city: e.target.value }))} />
              <input className="input-ui px-3 py-2" placeholder="State" value={deliveryAddr.state} onChange={(e) => setDeliveryAddr((p) => ({ ...p, state: e.target.value }))} />
              <input className="input-ui px-3 py-2 md:col-span-2" placeholder="PIN code" value={deliveryAddr.pin} onChange={(e) => setDeliveryAddr((p) => ({ ...p, pin: e.target.value }))} />
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Leave blank to use billing address for delivery</p>
          </div>
          <textarea className="input-ui col-span-1 px-3 py-2 md:col-span-2" rows={3} placeholder="Notes" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
          <div className="col-span-1 flex justify-end gap-2 md:col-span-2">
            <button type="button" onClick={onClose} className="btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button disabled={submitting} className="btn-primary px-4 py-2 text-sm font-medium disabled:opacity-60">{submitting ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </div>
      </div>
    </div>
  );
}
