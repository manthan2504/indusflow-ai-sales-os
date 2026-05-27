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

export function useQuotations() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err.message ?? "Quotation request failed");
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchByRfq = useCallback((rfqId) => run(() => {
    const id = requireId("rfqId", rfqId);
    return apiJson(`/api/rfqs/${id}/quotations`, { token: getStoredToken() });
  }), [run]);

  const fetchGlobal = useCallback((query = {}) => run(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    });
    const qs = params.toString();
    const path = qs ? `/api/quotations?${qs}` : "/api/quotations";
    return apiJson(path, { token: getStoredToken() });
  }), [run]);

  const getById = useCallback((id) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}`, { token: getStoredToken() });
  }), [run]);

  const create = useCallback((rfqId, payload) => run(() => {
    const id = requireId("rfqId", rfqId);
    return apiJson(`/api/rfqs/${id}/quotations`, {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  const update = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  const remove = useCallback((id) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}`, {
      method: "DELETE",
      token: getStoredToken()
    });
  }), [run]);

  const send = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/send`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload ?? {})
    });
  }), [run]);

  const updateStatus = useCallback((id, status, payload = {}) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/status`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify({ status, ...payload })
    });
  }), [run]);

  const updateApproval = useCallback((id, approved) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/approval`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(typeof approved === "object" ? approved : { approved })
    });
  }), [run]);

  const updateNegotiation = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/negotiation`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  const updateInvoiceFinance = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/invoice-finance`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  const getRevisionComparison = useCallback((id, compareToId) => run(() => {
    const quotationId = requireId("quotationId", id);
    const params = new URLSearchParams();
    if (compareToId) params.set("compare_to", String(compareToId));
    const qs = params.toString();
    return apiJson(`/api/quotations/${quotationId}/revision-compare${qs ? `?${qs}` : ""}`, { token: getStoredToken() });
  }), [run]);

  const getNextBestAction = useCallback((id) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/next-best-action`, { token: getStoredToken() });
  }), [run]);

  const createRevision = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/revision`, {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload ?? {})
    });
  }), [run]);

  const duplicate = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/duplicate`, {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload ?? {})
    });
  }), [run]);

  const convertToInvoice = useCallback((id) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/convert-to-invoice`, {
      method: "POST",
      token: getStoredToken()
    });
  }), [run]);

  const emailDraft = useCallback((id, payload = {}) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/email-draft`, {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  const sendEmail = useCallback((id, payload) => run(() => {
    const quotationId = requireId("quotationId", id);
    return apiJson(`/api/quotations/${quotationId}/email-send`, {
      method: "POST",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);

  return { loading, error, fetchByRfq, fetchGlobal, getById, create, update, remove, send, updateStatus, updateApproval, updateNegotiation, updateInvoiceFinance, getRevisionComparison, getNextBestAction, createRevision, duplicate, convertToInvoice, emailDraft, sendEmail };
}
