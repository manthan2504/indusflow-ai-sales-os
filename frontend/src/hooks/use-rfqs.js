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

export function useRFQs() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const run = useCallback(async (fn) => { setLoading(true); setError(null); try { return await fn(); } catch (err) { setError(err.message ?? "RFQ request failed"); throw err; } finally { setLoading(false); } }, []);
  const fetchByLead = useCallback((leadId) => run(() => {
    const id = requireId("leadId", leadId);
    return apiJson(`/api/leads/${id}/rfqs`, { token: getStoredToken() });
  }), [run]);
  const fetchGlobal = useCallback((query = {}) => run(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") params.set(k, String(v)); });
    const qs = params.toString();
    const path = qs ? `/api/rfqs?${qs}` : "/api/rfqs";
    return apiJson(path, { token: getStoredToken() });
  }), [run]);
  const getById = useCallback((id) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/rfqs/${rfqId}`, { token: getStoredToken() });
  }), [run]);
  const create = useCallback((leadId, payload) => run(() => {
    const id = requireId("leadId", leadId);
    return apiJson(`/api/leads/${id}/rfqs`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) });
  }), [run]);
  const update = useCallback((id, payload) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/rfqs/${rfqId}`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify(payload) });
  }), [run]);
  const updateStatus = useCallback((id, payload) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/rfqs/${rfqId}/status`, { method: "PATCH", token: getStoredToken(), body: JSON.stringify(payload) });
  }), [run]);
  const remove = useCallback((id) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/rfqs/${rfqId}`, { method: "DELETE", token: getStoredToken() });
  }), [run]);
  const parseScope = useCallback((id) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/ai/rfqs/${rfqId}/parse-scope`, { method: "POST", token: getStoredToken() });
  }), [run]);
  const recommendVendors = useCallback((id) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/rfqs/${rfqId}/recommend-vendors`, { method: "POST", token: getStoredToken() });
  }), [run]);
  const getVendorRecommendations = useCallback((id) => run(() => {
    const rfqId = requireId("rfqId", id);
    return apiJson(`/api/rfqs/${rfqId}/vendor-recommendations`, { token: getStoredToken() });
  }), [run]);
  const updateVendorRecommendationStatus = useCallback((rfqId, recommendationId, payload) => run(() => {
    const safeRfqId = requireId("rfqId", rfqId);
    const safeRecommendationId = requireId("recommendationId", recommendationId);
    return apiJson(`/api/rfqs/${safeRfqId}/vendor-recommendations/${safeRecommendationId}/status`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
  }), [run]);
  return {
    loading,
    error,
    fetchByLead,
    fetchGlobal,
    getById,
    create,
    update,
    updateStatus,
    remove,
    parseScope,
    recommendVendors,
    getVendorRecommendations,
    updateVendorRecommendationStatus
  };
}
