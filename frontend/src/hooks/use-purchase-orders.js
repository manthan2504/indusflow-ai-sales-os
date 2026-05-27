"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

function requireId(name, value) {
  if (!value || String(value).trim() === "") throw new Error(`${name} is required`);
  return String(value);
}

export function usePurchaseOrders() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try { return await fn(); }
    catch (err) { setError(err?.message ?? "Purchase order request failed"); throw err; }
    finally { setLoading(false); }
  }, []);

  const list = useCallback((query = {}) => run(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    });
    const qs = params.toString();
    return apiJson(qs ? `/api/purchase-orders?${qs}` : "/api/purchase-orders", { token: getStoredToken() });
  }), [run]);

  const getById = useCallback((id) => run(() => apiJson(`/api/purchase-orders/${requireId("purchaseOrderId", id)}`, { token: getStoredToken() })), [run]);
  const create = useCallback((payload) => run(() => apiJson("/api/purchase-orders", { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const update = useCallback((id, payload) => run(() => apiJson(`/api/purchase-orders/${requireId("purchaseOrderId", id)}`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const remove = useCallback((id) => run(() => apiJson(`/api/purchase-orders/${requireId("purchaseOrderId", id)}`, { method: "DELETE", token: getStoredToken() })), [run]);
  const updateStatus = useCallback((id, status) => run(() => apiJson(`/api/purchase-orders/${requireId("purchaseOrderId", id)}/status`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify({ status }) })), [run]);

  return { loading, error, list, getById, create, update, remove, updateStatus };
}
