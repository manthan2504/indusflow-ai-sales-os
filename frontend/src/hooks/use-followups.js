"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useFollowups() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err.message ?? "Follow-up request failed");
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchByLead = useCallback((leadId) => run(() => apiJson(`/api/leads/${leadId}/followups`, { token: getStoredToken() })), [run]);
  const fetchGlobal = useCallback((query = {}) => run(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    });
    return apiJson(`/api/followups?${params.toString()}`, { token: getStoredToken() });
  }), [run]);
  const create = useCallback((leadId, payload) => run(() => apiJson(`/api/leads/${leadId}/followups`, {
    method: "POST",
    token: getStoredToken(),
    body: JSON.stringify(payload)
  })), [run]);
  const update = useCallback((id, payload) => run(() => apiJson(`/api/followups/${id}`, {
    method: "PATCH",
    token: getStoredToken(),
    body: JSON.stringify(payload)
  })), [run]);
  const complete = useCallback((id, payload = {}) => run(() => apiJson(`/api/followups/${id}/complete`, {
    method: "PATCH",
    token: getStoredToken(),
    body: JSON.stringify(payload)
  })), [run]);
  const cancel = useCallback((id) => run(() => apiJson(`/api/followups/${id}/cancel`, {
    method: "PATCH",
    token: getStoredToken(),
    body: JSON.stringify({})
  })), [run]);
  const remove = useCallback((id) => run(() => apiJson(`/api/followups/${id}`, {
    method: "DELETE",
    token: getStoredToken()
  })), [run]);

  return { loading, error, fetchByLead, fetchGlobal, create, update, complete, cancel, remove };
}