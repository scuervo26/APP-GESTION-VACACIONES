/**
 * useNotifications Hook
 *
 * Manages notifications with real-time updates.
 * Provides unread count, notification list, and mark as read functionality.
 * Includes reconnection with exponential backoff.
 *
 * @module hooks/useNotifications
 */

import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { logger } from '../logger';
import type { Notification } from '../types';

interface UseNotificationsOptions {
  /** Employee ID to filter notifications */
  employeeId?: string;
  /** Maximum notifications to fetch */
  limit?: number;
  /** Enable/disable the subscription */
  enabled?: boolean;
}

interface UseNotificationsReturn {
  /** List of notifications */
  notifications: Notification[];
  /** Count of unread notifications */
  unreadCount: number;
  /** Loading state */
  isLoading: boolean;
  /** Error state */
  error: string | null;
  /** Mark a single notification as read */
  markAsRead: (notificationId: string) => Promise<void>;
  /** Mark all notifications as read */
  markAllAsRead: () => Promise<void>;
  /** Refresh notifications */
  refresh: () => Promise<void>;
  /** Connection status */
  isConnected: boolean;
}

type NotificationPayload = RealtimePostgresChangesPayload<{
  [key: string]: unknown;
}>;

const MAX_RECONNECT_RETRIES = 10;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;

export function useNotifications(options: UseNotificationsOptions = {}): UseNotificationsReturn {
  const { employeeId, limit = 20, enabled = true } = options;

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectCountRef = useRef(0);

  // Fetch notifications
  const fetchNotifications = useCallback(async () => {
    if (!employeeId) return;

    try {
      setIsLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('notifications')
        .select('*')
        .eq('employee_id', employeeId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (fetchError) throw fetchError;

      const notifs = (data || []) as Notification[];
      setNotifications(notifs);
      setUnreadCount(notifs.filter((n) => !n.is_read).length);
    } catch (err) {
      logger.error('notifications.fetch_failed', { error: err });
      setError(err instanceof Error ? err.message : 'Failed to fetch notifications');
    } finally {
      setIsLoading(false);
    }
  }, [employeeId, limit]);

  // Handle real-time changes
  const handleChange = useCallback(
    (payload: NotificationPayload) => {
      const { eventType, new: newRecord, old: oldRecord } = payload;

      logger.debug('notifications.realtime.change', { eventType });

      switch (eventType) {
        case 'INSERT':
          if (newRecord) {
            const newNotif = newRecord as unknown as Notification;
            setNotifications((prev) => [newNotif, ...prev].slice(0, limit));
            if (!newNotif.is_read) {
              setUnreadCount((prev) => prev + 1);
            }
          }
          break;

        case 'UPDATE':
          if (newRecord) {
            const updatedNotif = newRecord as unknown as Notification;
            setNotifications((prev) => {
              const updated = prev.map((n) => (n.id === updatedNotif.id ? updatedNotif : n));
              setUnreadCount(updated.filter((n) => !n.is_read).length);
              return updated;
            });
          }
          break;

        case 'DELETE':
          if (oldRecord) {
            const deletedNotif = oldRecord as unknown as Notification;
            setNotifications((prev) => prev.filter((n) => n.id !== deletedNotif.id));
            if (!deletedNotif.is_read) {
              setUnreadCount((prev) => Math.max(0, prev - 1));
            }
          }
          break;
      }
    },
    [limit]
  );

  // Mark single notification as read
  const markAsRead = useCallback(
    async (notificationId: string) => {
      try {
        // Optimistic update
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === notificationId ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));

        // Call database function
        const { error: rpcError } = await supabase.rpc('mark_notification_read', {
          p_notification_id: notificationId,
        });

        if (rpcError) {
          logger.error('notifications.mark_read_failed', { error: rpcError });
          // Revert on error
          fetchNotifications();
        }
      } catch (err) {
        logger.error('notifications.mark_read_failed', { error: err });
        fetchNotifications();
      }
    },
    [fetchNotifications]
  );

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    try {
      // Optimistic update
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true, read_at: n.read_at || now }))
      );
      setUnreadCount(0);

      // Call database function
      const { error: rpcError } = await supabase.rpc('mark_all_notifications_read');

      if (rpcError) {
        logger.error('notifications.mark_all_read_failed', { error: rpcError });
        // Revert on error
        fetchNotifications();
      }
    } catch (err) {
      logger.error('notifications.mark_all_read_failed', { error: err });
      fetchNotifications();
    }
  }, [fetchNotifications]);

  // Set up real-time subscription with reconnection
  useEffect(() => {
    if (!enabled || !employeeId) return;

    const cleanupReconnectTimeout = () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };

    const subscribe = () => {
      // Clean up previous channel
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }

      const channelName = `notifications:${employeeId}:${Date.now()}`;

      const channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `employee_id=eq.${employeeId}`,
          },
          handleChange
        )
        .subscribe((channelStatus) => {
          logger.info('notifications.realtime.subscription', { status: channelStatus });

          if (channelStatus === 'SUBSCRIBED') {
            setIsConnected(true);
            if (reconnectCountRef.current > 0) {
              logger.info('notifications.realtime.reconnected', {
                attempts: reconnectCountRef.current,
              });
              fetchNotifications();
            }
            reconnectCountRef.current = 0;
          }

          if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
            setIsConnected(false);
            logger.warn('notifications.realtime.disconnected', { status: channelStatus });

            if (reconnectCountRef.current < MAX_RECONNECT_RETRIES) {
              const backoff = Math.min(
                INITIAL_BACKOFF_MS * 2 ** reconnectCountRef.current,
                MAX_BACKOFF_MS
              );
              reconnectCountRef.current += 1;
              logger.info('notifications.realtime.scheduling_reconnect', {
                attempt: reconnectCountRef.current,
                backoffMs: backoff,
              });

              cleanupReconnectTimeout();
              reconnectTimeoutRef.current = setTimeout(() => {
                subscribe();
              }, backoff);
            } else {
              logger.error('notifications.realtime.max_retries_exceeded');
            }
          }
        });

      channelRef.current = channel;
    };

    // Initial fetch
    fetchNotifications();

    // Start subscription
    subscribe();

    // Cleanup
    return () => {
      cleanupReconnectTimeout();
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [enabled, employeeId, fetchNotifications, handleChange]);

  return {
    notifications,
    unreadCount,
    isLoading,
    error,
    markAsRead,
    markAllAsRead,
    refresh: fetchNotifications,
    isConnected,
  };
}
