"use client";

import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

function getApiBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  return raw && String(raw).trim() ? String(raw).trim() : "http://localhost:4000";
}

export function useAICopilot({ leadId, autoLoadHealth = false } = {}) {
  const [summary, setSummary] = useState({ loading: false, error: null, data: null });
  const [followup, setFollowup] = useState({ loading: false, error: null, data: "" });
  const [composer, setComposer] = useState({ loading: false, error: null, data: null });
  const [health, setHealth] = useState({ loading: false, error: null, data: null });

  const fetchLeadSummary = useCallback(async (targetLeadId, options = {}) => {
    const id = targetLeadId ?? leadId;
    if (!id) return null;
    setSummary((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await apiJson(`/api/ai/leads/${id}/summary`, {
        method: "POST",
        token: getStoredToken(),
        body: JSON.stringify({ force_refresh: options.forceRefresh === true })
      });
      setSummary({ loading: false, error: null, data });
      return data;
    } catch (err) {
      setSummary((prev) => ({ ...prev, loading: false, error: err }));
      return null;
    }
  }, [leadId]);

  const generateFollowup = useCallback(async (targetLeadId, channel, tone) => {
    const id = targetLeadId ?? leadId;
    if (!id) return null;
    setFollowup((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await apiJson(`/api/ai/leads/${id}/followup`, {
        method: "POST",
        token: getStoredToken(),
        body: JSON.stringify({ channel, tone })
      });
      setFollowup({ loading: false, error: null, data: data.output_text ?? "" });
      return data;
    } catch (err) {
      setFollowup((prev) => ({ ...prev, loading: false, error: err }));
      return null;
    }
  }, [leadId]);

  const refreshHealthScore = useCallback(async (targetLeadId) => {
    const id = targetLeadId ?? leadId;
    if (!id) return null;
    setHealth((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/ai/leads/${id}/health-score`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getStoredToken()}`
        }
      });
      const body = await res.json();
      if (!body?.data) {
        throw new Error("Failed to load health score");
      }
      setHealth({ loading: false, error: res.ok ? null : new Error("AI_UNAVAILABLE"), data: body.data });
      return body.data;
    } catch (err) {
      setHealth((prev) => ({ ...prev, loading: false, error: err }));
      return null;
    }
  }, [leadId]);

  const composeMessage = useCallback(async (targetLeadId, payload) => {
    const id = targetLeadId ?? leadId;
    if (!id) return null;
    setComposer((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await apiJson(`/api/ai/leads/${id}/compose-message`, {
        method: "POST",
        token: getStoredToken(),
        body: JSON.stringify(payload)
      });
      setComposer({ loading: false, error: null, data });
      return data;
    } catch (err) {
      setComposer((prev) => ({ ...prev, loading: false, error: err }));
      return null;
    }
  }, [leadId]);

  useEffect(() => {
    if (!autoLoadHealth || !leadId) return;
    void refreshHealthScore(leadId);
  }, [autoLoadHealth, leadId, refreshHealthScore]);

  return {
    summary,
    followup,
    composer,
    health,
    fetchLeadSummary,
    generateFollowup,
    composeMessage,
    refreshHealthScore,
    setFollowup,
    setComposer
  };
}
