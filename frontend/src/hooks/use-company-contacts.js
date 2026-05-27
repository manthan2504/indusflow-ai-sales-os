"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useCompanyContacts() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err?.message ?? "Company contacts request failed");
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const list = useCallback((companyId) => run(() => apiJson(`/api/companies/${companyId}/contacts`, { token: getStoredToken() })), [run]);
  const create = useCallback((companyId, payload) => run(() => apiJson(`/api/companies/${companyId}/contacts`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const update = useCallback((companyId, contactId, payload) => run(() => apiJson(`/api/companies/${companyId}/contacts/${contactId}`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const deactivate = useCallback((companyId, contactId) => run(() => apiJson(`/api/companies/${companyId}/contacts/${contactId}`, { method: "DELETE", token: getStoredToken() })), [run]);
  const setPrimary = useCallback((companyId, contactId) => run(() => apiJson(`/api/companies/${companyId}/contacts/${contactId}/set-primary`, { method: "PATCH", token: getStoredToken() })), [run]);

  return { loading, error, list, create, update, deactivate, setPrimary };
}

