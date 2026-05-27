"use client";

import { useCallback, useState } from "react";
import { useRef } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useCompanies(initialParams = {}) {
  const initialParamsRef = useRef(initialParams);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const list = useCallback(async (params) => {
    const effectiveParams = params ?? initialParamsRef.current;
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      Object.entries(effectiveParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          query.set(key, String(value));
        }
      });
      const token = getStoredToken();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/companies?${query.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to fetch companies");
      }
      setItems(body.data ?? []);
      setMeta({
        total: body.total ?? 0,
        page: body.page ?? 1,
        limit: body.limit ?? 20
      });
      return body;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const create = useCallback(async (payload) => {
    const data = await apiJson("/api/companies", {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
    return data;
  }, []);

  const update = useCallback(async (id, payload) => {
    const data = await apiJson(`/api/companies/${id}`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
    return data;
  }, []);

  const remove = useCallback(async (id, options = {}) => {
    const query = options?.permanent ? "?mode=delete" : "";
    return apiJson(`/api/companies/${id}${query}`, {
      method: "DELETE",
      token: getStoredToken()
    });
  }, []);

  return {
    items,
    meta,
    loading,
    error,
    list,
    create,
    update,
    remove
  };
}
