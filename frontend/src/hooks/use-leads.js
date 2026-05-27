"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { clearStoredToken, getStoredToken } from "@/lib/auth-storage";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";

const STORAGE_KEY = "encon_leads_filters_v1";

function loadPrefs(defaults) {
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function useLeads(defaultFilters = {}) {
  const defaults = useMemo(
    () => ({
      status: "",
      priority: "",
      owner_id: "",
      product_category: "",
      closing_in: "",
      page: 1,
      limit: 50,
      ...defaultFilters
    }),
    [defaultFilters]
  );
  const [filters, setFilters] = useState(() => loadPrefs(defaults));
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 50 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const latestRequestRef = useRef(0);

  const list = useCallback(async (nextFilters = filters) => {
    const requestId = latestRequestRef.current + 1;
    latestRequestRef.current = requestId;
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      Object.entries(nextFilters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          query.set(key, String(value));
        }
      });
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFilters));
      }
      const token = getStoredToken();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/leads?${query.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const body = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          clearStoredToken();
          throw new Error("Session expired. Please log in again.");
        }
        throw new Error(body?.error?.message ?? "Failed to fetch leads");
      }
      if (requestId !== latestRequestRef.current) {
        return body;
      }
      setItems(body.data ?? []);
      setMeta({
        total: body.total ?? 0,
        page: body.page ?? 1,
        limit: body.limit ?? 50
      });
      return body;
    } catch (err) {
      if (requestId !== latestRequestRef.current) {
        return null;
      }
      setError(err.message);
      throw err;
    } finally {
      if (requestId === latestRequestRef.current) {
        setLoading(false);
      }
    }
  }, [filters]);

  const create = useCallback(async (payload) => {
    return apiJson("/api/leads", {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }, []);

  const update = useCallback(async (id, payload) => {
    return apiJson(`/api/leads/${id}`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }, []);

  const updateStatus = useCallback(async (id, status) => {
    return apiJson(`/api/leads/${id}/status`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify({ status })
    });
  }, []);

  const remove = useCallback(async (id, options = {}) => {
    const query = options?.permanent ? "?mode=delete" : "";
    return apiJson(`/api/leads/${id}${query}`, {
      method: "DELETE",
      token: getStoredToken()
    });
  }, []);

  useEffect(() => {
    void list(filters).catch(() => {});
  }, [filters, list]);

  useRefreshOnReturn(() => list(filters));

  return {
    items,
    meta,
    loading,
    error,
    filters,
    setFilters,
    list,
    create,
    update,
    updateStatus,
    remove
  };
}
