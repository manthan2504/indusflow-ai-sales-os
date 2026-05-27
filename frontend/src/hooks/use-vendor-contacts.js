"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useVendorContacts() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try { return await fn(); }
    catch (err) { setError(err?.message ?? "Vendor contacts request failed"); throw err; }
    finally { setLoading(false); }
  }, []);

  const list = useCallback((vendorId) => run(() => apiJson(`/api/vendors/${vendorId}/contacts`, { token: getStoredToken() })), [run]);
  const create = useCallback((vendorId, payload) => run(() => apiJson(`/api/vendors/${vendorId}/contacts`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const update = useCallback((vendorId, contactId, payload) => run(() => apiJson(`/api/vendors/${vendorId}/contacts/${contactId}`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const deactivate = useCallback((vendorId, contactId) => run(() => apiJson(`/api/vendors/${vendorId}/contacts/${contactId}`, { method: "DELETE", token: getStoredToken() })), [run]);
  const setPrimary = useCallback((vendorId, contactId) => run(() => apiJson(`/api/vendors/${vendorId}/contacts/${contactId}/set-primary`, { method: "PATCH", token: getStoredToken() })), [run]);

  return { loading, error, list, create, update, deactivate, setPrimary };
}
