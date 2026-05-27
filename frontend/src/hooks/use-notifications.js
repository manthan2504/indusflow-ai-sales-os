"use client";

import { useNotificationsContext } from "@/contexts/notifications-context";

export function useNotifications() {
  const {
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
  } = useNotificationsContext();

  return {
    notifications,
    unread_count: unreadCount,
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
  };
}

