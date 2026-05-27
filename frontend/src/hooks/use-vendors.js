"use client";

import { useCallback, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useVendors(initialParams = {}) {
  const initialRef = useRef(initialParams);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const list = useCallback(async (params) => {
    const effective = params ?? initialRef.current;
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      Object.entries(effective).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "") query.set(k, String(v));
      });
      const token = getStoredToken();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/vendors?${query.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(
          body?.error?.message ??
          body?.message ??
          (typeof body?.error === "string" ? body.error : null) ??
          "Failed to fetch vendors"
        );
      }
      setItems(body.data ?? []);
      setMeta({ total: body.total ?? 0, page: body.page ?? 1, limit: body.limit ?? 20 });
      return body;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const create = useCallback((payload) => apiJson("/api/vendors", { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) }), []);
  const update = useCallback((id, payload) => apiJson(`/api/vendors/${id}`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify(payload) }), []);
  const remove = useCallback((id, options = {}) => {
    const query = options?.permanent ? "?mode=delete" : "";
    return apiJson(`/api/vendors/${id}${query}`, { method: "DELETE", token: getStoredToken() });
  }, []);
  const zohoSheetStatus = useCallback(() => apiJson("/api/vendors/zoho-sheet/status", { token: getStoredToken() }), []);
  const zohoSheetConnectUrl = useCallback(() => apiJson("/api/vendors/zoho-sheet/connect-url", { token: getStoredToken() }), []);
  const zohoSheetCallback = useCallback((code) => apiJson("/api/vendors/zoho-sheet/callback", {
    method: "POST",
    token: getStoredToken(),
    body: JSON.stringify({ code })
  }), []);
  const syncFromZohoSheet = useCallback((payload = {}) => apiJson("/api/vendors/zoho-sheet/sync", {
    method: "POST",
    token: getStoredToken(),
    body: JSON.stringify(payload)
  }), []);
  const analyzeAllVendors = useCallback(() => apiJson("/api/ai/vendors/analyze-all", {
    method: "POST",
    token: getStoredToken()
  }), []);

  return {
    items,
    meta,
    loading,
    error,
    list,
    create,
    update,
    remove,
    zohoSheetStatus,
    zohoSheetConnectUrl,
    zohoSheetCallback,
    syncFromZohoSheet,
    analyzeAllVendors
  };
}
