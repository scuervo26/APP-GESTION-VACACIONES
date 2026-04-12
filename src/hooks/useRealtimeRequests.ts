/**
 * useRealtimeRequests Hook
 *
 * Subscribes to real-time changes on vacation_requests table.
 * Provides live updates when requests are created, updated, or deleted.
 * Includes reconnection with exponential backoff and optimistic updates.
 *
 * @module hooks/useRealtimeRequests
 */

import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { logger } from '../logger';
import type { VacationRequest } from '../types';

interface UseRealtimeRequestsOptions {
  /** Filter by employee ID (for employee view) */
  employeeId?: string;
  /** Filter by department ID (for manager view) */
  departmentId?: string;
  /** Filter by status */
  status?: string | string[];
  /** Enable/disable the subscription */
  enabled?: boolean;
  /** Callback when a request is inserted */
  onInsert?: (request: VacationRequest) => void;
  /** Callback when a request is updated */
  onUpdate?: (request: VacationRequest) => void;
  /** Callback when a request is deleted */
  onDelete?: (request: VacationRequest) => void;
}

interface UseRealtimeRequestsReturn {
  /** Current list of requests */
  requests: VacationRequest[];
  /** Loading state for initial fetch */
  isLoading: boolean;
  /** Error state */
  error: string | null;
  /** Manually refresh the data */
  refresh: (showLoading?: boolean) => Promise<void>;
  /** Connection status */
  isConnected: boolean;
}

type RequestPayload = RealtimePostgresChangesPayload<{
  [key: string]: unknown;
}>;

const MAX_RECONNECT_RETRIES = 10;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;

export function useRealtimeRequests(
  options: UseRealtimeRequestsOptions = {}
): UseRealtimeRequestsReturn {
  const {
    employeeId,
    departmentId,
    status,
    enabled = true,
    onInsert,
    onUpdate,
    onDelete,
  } = options;

  const [requests, setRequests] = useState<VacationRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectCountRef = useRef(0);

  // Fetch initial data
  const fetchRequests = useCallback(
    async (showLoading = true) => {
      try {
        if (showLoading) {
          setIsLoading(true);
        }
        setError(null);

        let query = supabase
          .from('vacation_requests')
          .select(`
          *,
          employee:employees!inner(
            id,
            full_name,
            email,
            department_id
          )
        `)
          .order('created_at', { ascending: false });

        // Apply filters
        if (employeeId) {
          query = query.eq('employee_id', employeeId);
        }

        if (departmentId) {
          query = query.eq('employee.department_id', departmentId);
        }

        if (status) {
          if (Array.isArray(status)) {
            query = query.in('status', status);
          } else {
            query = query.eq('status', status);
          }
        }

        const { data, error: fetchError } = await query;

        if (fetchError) throw fetchError;

        setRequests((data || []) as VacationRequest[]);
      } catch (err) {
        logger.error('requests.realtime.fetch_failed', { error: err });
        setError(err instanceof Error ? err.message : 'Failed to fetch requests');
      } finally {
        setIsLoading(false);
      }
    },
    [employeeId, departmentId, status]
  );

  // Handle real-time changes with optimistic updates
  const handleChange = useCallback(
    (payload: RequestPayload) => {
      const { eventType, new: newRecord, old: oldRecord } = payload;

      logger.debug('requests.realtime.change', { eventType });

      if (eventType === 'INSERT' && newRecord) {
        onInsert?.(newRecord as unknown as VacationRequest);
        // INSERT needs refetch for joined relation data (employee)
        void fetchRequests(false);
      }

      if (eventType === 'UPDATE' && newRecord) {
        onUpdate?.(newRecord as unknown as VacationRequest);
        // Optimistic: merge changed fields into existing record
        const updated = newRecord as Record<string, unknown>;
        setRequests((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
      }

      if (eventType === 'DELETE' && oldRecord) {
        onDelete?.(oldRecord as unknown as VacationRequest);
        // Optimistic: remove from local state
        const deleted = oldRecord as Record<string, unknown>;
        setRequests((prev) => prev.filter((r) => r.id !== deleted.id));
      }
    },
    [fetchRequests, onInsert, onUpdate, onDelete]
  );

  // Set up real-time subscription with reconnection
  useEffect(() => {
    if (!enabled) return;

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

      const channelName = `requests:${employeeId || departmentId || 'all'}:${Date.now()}`;

      let channel = supabase.channel(channelName);

      // Build filter string
      let filter: string | undefined;
      if (employeeId) {
        filter = `employee_id=eq.${employeeId}`;
      }

      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'vacation_requests',
          filter,
        },
        handleChange
      );

      channel.subscribe((channelStatus) => {
        logger.info('requests.realtime.subscription', { status: channelStatus });

        if (channelStatus === 'SUBSCRIBED') {
          setIsConnected(true);
          // Reset reconnect counter on successful connection
          if (reconnectCountRef.current > 0) {
            logger.info('requests.realtime.reconnected', { attempts: reconnectCountRef.current });
            // Refetch data after reconnection to catch missed changes
            void fetchRequests(false);
          }
          reconnectCountRef.current = 0;
        }

        if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
          setIsConnected(false);
          logger.warn('requests.realtime.disconnected', { status: channelStatus });

          if (reconnectCountRef.current < MAX_RECONNECT_RETRIES) {
            const backoff = Math.min(
              INITIAL_BACKOFF_MS * 2 ** reconnectCountRef.current,
              MAX_BACKOFF_MS
            );
            reconnectCountRef.current += 1;
            logger.info('requests.realtime.scheduling_reconnect', {
              attempt: reconnectCountRef.current,
              backoffMs: backoff,
            });

            cleanupReconnectTimeout();
            reconnectTimeoutRef.current = setTimeout(() => {
              subscribe();
            }, backoff);
          } else {
            logger.error('requests.realtime.max_retries_exceeded');
            setError('Conexion perdida. Recarga la pagina para reconectar.');
          }
        }
      });

      channelRef.current = channel;
    };

    // Initial fetch
    fetchRequests();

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
  }, [enabled, employeeId, departmentId, fetchRequests, handleChange]);

  return {
    requests,
    isLoading,
    error,
    refresh: fetchRequests,
    isConnected,
  };
}
