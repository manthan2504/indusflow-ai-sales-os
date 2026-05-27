"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiJson } from "@/lib/api";
import { getStoredToken } from "@/lib/auth-storage";
import { useAuth } from "@/contexts/auth-context";

const NotificationsContext = createContext(null);

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busyKeys, setBusyKeys] = useState({});
  const [dismissingAll, setDismissingAll] = useState(false);

  const fetchCount = useCallback(async () => {
    if (user?.role === "accountant") {
      setUnreadCount(0);
      return 0;
    }
    try {
      setError(null);
      const data = await apiJson("/api/notifications/count", { token: getStoredToken() });
      const count = Number(data?.unread_count ?? 0);
      setUnreadCount(count);
      return count;
    } catch (err) {
      setError(err?.message ?? "Failed to load reminder count");
      throw err;
    }
  }, [user?.role]);

  const fetchAll = useCallback(async () => {
    if (user?.role === "accountant") {
      setNotifications([]);
      setUnreadCount(0);
      return [];
    }
    setLoading(true);
    try {
      setError(null);
      const data = await apiJson("/api/notifications", { token: getStoredToken() });
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(list);
      setUnreadCount(Number(data?.unread_count ?? list.length));
      return list;
    } catch (err) {
      setError(err?.message ?? "Failed to load reminders");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  const dismiss = useCallback(async (notificationKey) => {
    if (busyKeys[notificationKey]) return;
    setError(null);
    setBusyKeys((prev) => ({ ...prev, [notificationKey]: true }));
    const prevNotifications = notifications;
    const prevCount = unreadCount;
    setNotifications((prev) => prev.filter((n) => n.notification_key !== notificationKey));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await apiJson("/api/notifications/dismiss", {
        method: "POST",
        token: getStoredToken(),
        body: JSON.stringify({ notification_key: notificationKey })
      });
    } catch (err) {
      setNotifications(prevNotifications);
      setUnreadCount(prevCount);
      setError(err?.message ?? "Failed to dismiss reminder");
      throw err;
    } finally {
      setBusyKeys((prev) => {
        const next = { ...prev };
        delete next[notificationKey];
        return next;
      });
    }
  }, [busyKeys, notifications, unreadCount]);

  const dismissAll = useCallback(async () => {
    if (dismissingAll) return 0;
    setDismissingAll(true);
    setError(null);
    const previousCount = unreadCount;
    const previousNotifications = notifications;
    setNotifications([]);
    setUnreadCount(0);
    try {
      await apiJson("/api/notifications/dismiss-all", {
        method: "POST",
        token: getStoredToken(),
        body: JSON.stringify({})
      });
      return previousCount;
    } catch (err) {
      setNotifications(previousNotifications);
      setUnreadCount(previousCount);
      setError(err?.message ?? "Failed to dismiss all reminders");
      throw err;
    } finally {
      setDismissingAll(false);
    }
  }, [dismissingAll, notifications, unreadCount]);

  useEffect(() => {
    if (user?.role === "accountant") {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    void fetchCount().catch(() => {});
  }, [fetchCount, user?.role]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      error,
      busyKeys,
      dismissingAll,
      fetchCount,
      fetchAll,
      dismiss,
      dismissAll,
      setNotifications,
      setUnreadCount
    }),
    [notifications, unreadCount, loading, error, busyKeys, dismissingAll, fetchCount, fetchAll, dismiss, dismissAll]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotificationsContext() {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotificationsContext must be used within NotificationsProvider");
  }
  return context;
}

