import { supabase } from '../supabaseClient';
import type { AuditLog, AuditAction, AuditEntity, Role } from '../../types';
import { logger } from '../../logger';

export interface GetAuditLogsOptions {
  action?: AuditAction | AuditAction[];
  entity?: AuditEntity | AuditEntity[];
  actorId?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
  search?: string;
}

export interface PaginatedResponse<T> {
  data: T | null;
  error: string | null;
  count: number | null;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

export interface AuditLogActor {
  id: string;
  full_name: string;
  email: string;
  role: Role;
}

export async function getAuditLogs(
  options: GetAuditLogsOptions = {}
): Promise<PaginatedResponse<AuditLog[]>> {
  try {
    let query = supabase
      .from('audit_logs')
      .select(
        `*, actor:employees!actor_employee_id(id, full_name, email, role)`,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false });

    if (options.action) {
      if (Array.isArray(options.action)) {
        query = query.in('action', options.action);
      } else {
        query = query.eq('action', options.action);
      }
    }

    if (options.entity) {
      if (Array.isArray(options.entity)) {
        query = query.in('entity', options.entity);
      } else {
        query = query.eq('entity', options.entity);
      }
    }

    if (options.actorId) {
      query = query.eq('actor_employee_id', options.actorId);
    }

    if (options.startDate) {
      query = query.gte('created_at', options.startDate);
    }

    if (options.endDate) {
      query = query.lte('created_at', options.endDate);
    }

    if (options.search) {
      const term = options.search.trim();
      if (term) {
        query = query.or(
          `action.ilike.%${term}%,entity.ilike.%${term}%`
        );
      }
    }

    if (options.limit) {
      const offset = options.offset ?? 0;
      query = query.range(offset, offset + options.limit - 1);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    return { data: data as AuditLog[], error: null, count: count ?? null };
  } catch (err) {
    logger.error('api.audit_logs.get_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to fetch audit logs',
      count: null,
    };
  }
}

export async function getAuditLogActors(): Promise<ApiResponse<AuditLogActor[]>> {
  try {
    const { data, error } = await supabase
      .from('employees')
      .select('id, full_name, email, role')
      .eq('is_active', true)
      .order('full_name', { ascending: true });

    if (error) throw error;

    return { data: data as AuditLogActor[], error: null };
  } catch (err) {
    logger.error('api.audit_logs.get_actors_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to fetch audit log actors',
    };
  }
}
