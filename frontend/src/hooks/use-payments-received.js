"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

function requireId(name, value) {
  if (!value || String(value).trim() === "" || String(value) === "undefined" || String(value) === "null") {
    throw new Error(`${name} is required`);
  }
  return String(value);
}

export function usePaymentsReceived() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err.message ?? "Payments received request failed");
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const list = useCallback((query = {}) => run(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    });
    const qs = params.toString();
    return apiJson(`/api/payments-received${qs ? `?${qs}` : ""}`, { token: getStoredToken() });
  }), [run]);

  const getById = useCallback((id) => run(() => {
    const paymentId = requireId("paymentId", id);
    return apiJson(`/api/payments-received/${paymentId}`, { token: getStoredToken() });
  }), [run]);

  const create = useCallback((payload) => run(() => apiJson("/api/payments-received", {
    method: "POST",
    token: getStoredToken(),
    body: JSON.stringify(payload)
  })), [run]);

  const update = useCallback((id, payload) => run(() => {
    const paymentId = requireId("paymentId", id);
    return apiJson(`/api/payments-received/${paymentId}`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  const remove = useCallback((id) => run(() => {
    const paymentId = requireId("paymentId", id);
    return apiJson(`/api/payments-received/${paymentId}`, {
      method: "DELETE",
      token: getStoredToken()
    });
  }), [run]);

  const getOutstandingInvoices = useCallback((query = {}) => run(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    });
    const qs = params.toString();
    return apiJson(`/api/payments-received/outstanding-invoices${qs ? `?${qs}` : ""}`, { token: getStoredToken() });
  }), [run]);

  return { loading, error, list, getById, create, update, remove, getOutstandingInvoices };
}
