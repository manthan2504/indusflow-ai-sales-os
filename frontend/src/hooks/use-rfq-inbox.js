"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useRfqInbox() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err?.message ?? "RFQ Inbox request failed");
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const scan = useCallback((days = 15) => run(() => apiJson(`/api/rfq-inbox/scan?days=${days}`, { token: getStoredToken() })), [run]);
  const detected = useCallback(() => run(() => apiJson("/api/rfq-inbox/detected", { token: getStoredToken() })), [run]);
  const convert = useCallback((detectedId, payload) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/convert`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const ignore = useCallback((detectedId, payload = {}) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/ignore`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const linkExistingLead = useCallback((detectedId, leadId) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/link-existing-lead`, { method: "POST", token: getStoredToken(), body: JSON.stringify({ leadId }) })), [run]);
  const thread = useCallback((detectedId) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/thread`, { token: getStoredToken() })), [run]);
  const summariseThread = useCallback((detectedId) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/thread-summary`, { method: "POST", token: getStoredToken() })), [run]);
  const aiReplyDraft = useCallback((detectedId, payload) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/ai-reply-draft`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const sendReply = useCallback((detectedId, payload) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/send-reply`, { method: "POST", token: getStoredToken(), body: JSON.stringify(payload) })), [run]);
  const attachments = useCallback((detectedId) => run(() => apiJson(`/api/rfq-inbox/${detectedId}/attachments`, { token: getStoredToken() })), [run]);
  const sentReplies = useCallback(() => run(() => apiJson("/api/rfq-inbox/sent", { token: getStoredToken() })), [run]);
  const companyAnalysis = useCallback((companyId) => run(() => apiJson(`/api/rfq-inbox/company-analysis?company_id=${encodeURIComponent(companyId)}`, { token: getStoredToken() })), [run]);
  const attachmentBlob = useCallback((detectedId, attachmentId, disposition = "attachment") => run(async () => {
    const token = getStoredToken();
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/rfq-inbox/${detectedId}/attachments/${attachmentId}/content?disposition=${disposition}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || "Failed to fetch attachment");
    }
    return {
      blob: await response.blob(),
      contentType: response.headers.get("content-type") || "application/octet-stream",
      disposition: response.headers.get("content-disposition") || ""
    };
  }), [run]);
  const zohoStatus = useCallback(() => run(() => apiJson("/api/rfq-inbox/zoho/status", { token: getStoredToken() })), [run]);
  const zohoConnectUrl = useCallback(() => run(() => apiJson("/api/rfq-inbox/zoho/connect-url", { token: getStoredToken() })), [run]);
  const zohoCallback = useCallback((code) => run(() => apiJson("/api/rfq-inbox/zoho/callback", { method: "POST", token: getStoredToken(), body: JSON.stringify({ code }) })), [run]);

  return { loading, error, scan, detected, convert, ignore, linkExistingLead, thread, summariseThread, aiReplyDraft, sendReply, attachments, attachmentBlob, sentReplies, companyAnalysis, zohoStatus, zohoConnectUrl, zohoCallback };
}

// Backward-compatible alias for older imports that used the all-caps acronym form.
export const useRFQInbox = useRfqInbox;
