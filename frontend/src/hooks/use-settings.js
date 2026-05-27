"use client";

import { useCallback, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";

function requireId(name, value) {
  if (!value || String(value).trim() === "") throw new Error(`${name} is required`);
  return String(value);
}

export function useSettings() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err?.message ?? "Settings request failed");
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const getWorkspace = useCallback(
    () => run(() => apiJson("/api/settings/workspace", { token: getStoredToken() })),
    [run]
  );

  const updateWorkspaceProfile = useCallback(
    (payload) =>
      run(() =>
        apiJson("/api/settings/workspace/profile", {
          method: "PATCH",
          token: getStoredToken(),
          body: JSON.stringify(payload)
        })
      ),
    [run]
  );

  const updateWorkflowAutomation = useCallback(
    (payload) =>
      run(() =>
        apiJson("/api/settings/workspace/workflow-automation", {
          method: "PATCH",
          token: getStoredToken(),
          body: JSON.stringify(payload)
        })
      ),
    [run]
  );

  const updateDocumentPreferences = useCallback(
    (payload) =>
      run(() =>
        apiJson("/api/settings/workspace/document-preferences", {
          method: "PATCH",
          token: getStoredToken(),
          body: JSON.stringify(payload)
        })
      ),
    [run]
  );

  const createDocumentTemplate = useCallback(
    (payload) =>
      run(() =>
        apiJson("/api/settings/workspace/document-templates", {
          method: "POST",
          token: getStoredToken(),
          body: JSON.stringify(payload)
        })
      ),
    [run]
  );

  const createAccessUser = useCallback(
    (payload) =>
      run(() =>
        apiJson("/api/settings/workspace/access-users", {
          method: "POST",
          token: getStoredToken(),
          body: JSON.stringify(payload)
        })
      ),
    [run]
  );

  const updateAccessUser = useCallback(
    (id, payload) =>
      run(() =>
        apiJson(`/api/settings/workspace/access-users/${requireId("accessUserId", id)}`, {
          method: "PATCH",
          token: getStoredToken(),
          body: JSON.stringify(payload)
        })
      ),
    [run]
  );

  const deactivateAccessUser = useCallback(
    (id) =>
      run(() =>
        apiJson(`/api/settings/workspace/access-users/${requireId("accessUserId", id)}`, {
          method: "DELETE",
          token: getStoredToken()
        })
      ),
    [run]
  );

  const deleteAccessUser = useCallback(
    (id) =>
      run(() =>
        apiJson(`/api/settings/workspace/access-users/${requireId("accessUserId", id)}/permanent`, {
          method: "DELETE",
          token: getStoredToken()
        })
      ),
    [run]
  );

  return {
    loading,
    error,
    getWorkspace,
    updateWorkspaceProfile,
    updateWorkflowAutomation,
    updateDocumentPreferences,
    createDocumentTemplate,
    createAccessUser,
    updateAccessUser,
    deactivateAccessUser,
    deleteAccessUser
  };
}
