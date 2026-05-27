"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

export function useNotes(leadId) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchNotes = useCallback(async () => {
    if (!leadId) return [];
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson(`/api/leads/${leadId}/notes`, { token: getStoredToken() });
      setItems(data ?? []);
      return data ?? [];
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  const create = useCallback(async (payload, user) => {
    if (!leadId) return null;
    setError(null);
    const optimistic = {
      id: `temp-${Date.now()}`,
      lead_id: leadId,
      created_by: user?.id,
      created_by_name: user?.full_name ?? user?.email ?? "You",
      note_type: payload.note_type ?? "general",
      body: payload.body,
      is_pinned: false,
      contact_id: payload.contact_id ?? null,
      contact_person: null,
      contact_name: payload.contact_name ?? null,
      interaction_date: payload.interaction_date ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      _optimistic: true
    };
    setItems((prev) => [optimistic, ...prev]);
    try {
      const saved = await apiJson(`/api/leads/${leadId}/notes`, {
        method: "POST",
        token: getStoredToken(),
        body: JSON.stringify(payload)
      });
      setItems((prev) => [saved, ...prev.filter((note) => note.id !== optimistic.id)]);
      return saved;
    } catch (err) {
      setItems((prev) => prev.filter((note) => note.id !== optimistic.id));
      setError(err.message);
      throw err;
    }
  }, [leadId]);

  const update = useCallback(async (id, payload) => {
    const updated = await apiJson(`/api/notes/${id}`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify(payload)
    });
    setItems((prev) => prev.map((n) => (n.id === id ? updated : n)));
    return updated;
  }, []);

  const remove = useCallback(async (id) => {
    await apiJson(`/api/notes/${id}`, {
      method: "DELETE",
      token: getStoredToken()
    });
    setItems((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const pin = useCallback(async (id, isPinned = true) => {
    const updated = await apiJson(`/api/notes/${id}/pin`, {
      method: "PATCH",
      token: getStoredToken(),
      body: JSON.stringify({ is_pinned: isPinned })
    });
    setItems((prev) => prev.map((n) => {
      if (n.lead_id !== updated.lead_id) return n;
      if (!isPinned) {
        if (n.id === id) return { ...updated, is_pinned: false };
        return n;
      }
      return { ...n, is_pinned: n.id === id };
    }));
    return updated;
  }, []);

  const fetchGlobalNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson("/api/notes", { token: getStoredToken() });
      setItems(data ?? []);
      return data ?? [];
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const summarise = useCallback(async (id) => {
    const data = await apiJson(`/api/ai/notes/${id}/summarise`, {
      method: "POST",
      token: getStoredToken()
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, ai_summary: data.ai_summary } : n)));
    return data;
  }, []);

  return {
    items,
    loading,
    error,
    setItems,
    fetchNotes,
    fetchGlobalNotes,
    create,
    update,
    remove,
    pin,
    summarise
  };
}
