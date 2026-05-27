"use client";

import { useCallback, useState } from "react";
import { getStoredToken } from "@/lib/auth-storage";
import { apiJson } from "@/lib/api";

function getApiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
}

export function useDocuments(entityType, entityId) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const list = useCallback(async () => {
    if (!entityType || !entityId) return [];
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson(`/api/documents/${entityType}/${entityId}`, {
        token: getStoredToken()
      });
      setItems(data ?? []);
      return data ?? [];
    } catch (err) {
      setError(err.message ?? "Failed to fetch documents");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  const upload = useCallback(async ({ files, category, description }) => {
    if (!entityType || !entityId) throw new Error("Entity context missing");
    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file);
    }
    formData.append("category", category || "other");
    if (description) formData.append("description", description);
    const token = getStoredToken();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    let res;
    try {
      res = await fetch(`${getApiBaseUrl()}/api/documents/${entityType}/${entityId}`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
        signal: controller.signal
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("Upload timed out. Please check backend server and try again.");
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error?.message ?? "Upload failed");
    }
    await list();
    return body?.data ?? [];
  }, [entityType, entityId, list]);

  const download = useCallback(async (document) => {
    const token = getStoredToken();
    const res = await fetch(`${getApiBaseUrl()}/api/documents/${document.id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      throw new Error("Download failed");
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = window.document.createElement("a");
    a.href = url;
    a.download = document.file_name || "document";
    window.document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }, []);

  const remove = useCallback(async (documentId) => {
    await apiJson(`/api/documents/${documentId}`, {
      method: "DELETE",
      token: getStoredToken()
    });
    await list();
  }, [list]);

  return { items, loading, error, list, upload, download, remove };
}
