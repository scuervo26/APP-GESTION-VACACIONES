/**
 * Vacation Requests API
 * 
 * Typed API functions for vacation request operations.
 * Provides a clean interface for CRUD operations with proper error handling.
 * 
 * @module lib/api/requests
 */

import { supabase } from '../supabaseClient';
import { 
  VacationRequest, 
  RequestStatus, 
  RequestType,
  ApproveRequestResult,
  CancelRequestResult 
} from '../../types';
import { logger } from '../../logger';

// ============================================================================
// TYPES
// ============================================================================

interface CreateRequestInput {
  organization_id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  type?: RequestType;
  reason?: string;
}

export interface GetRequestsOptions {
  employeeId?: string;
  departmentId?: string;
  status?: RequestStatus | RequestStatus[];
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

// ============================================================================
// API FUNCTIONS
// ============================================================================

/**
 * Get vacation requests with optional filters
 */
export async function getRequests(
  options: GetRequestsOptions = {}
): Promise<ApiResponse<VacationRequest[]>> {
  try {
    let query = supabase
      .from('vacation_requests')
      .select(`
        *,
        employee:employees!inner(
          id,
          full_name,
          email,
          department_id,
          department:departments(name)
        )
      `)
      .order('created_at', { ascending: false });

    // Apply filters
    if (options.employeeId) {
      query = query.eq('employee_id', options.employeeId);
    }

    if (options.departmentId) {
      query = query.eq('employee.department_id', options.departmentId);
    }

    if (options.status) {
      if (Array.isArray(options.status)) {
        query = query.in('status', options.status);
      } else {
        query = query.eq('status', options.status);
      }
    }

    if (options.startDate) {
      query = query.gte('start_date', options.startDate);
    }

    if (options.endDate) {
      query = query.lte('end_date', options.endDate);
    }

    if (options.limit) {
      query = query.limit(options.limit);
    }

    if (options.offset) {
      query = query.range(options.offset, options.offset + (options.limit || 10) - 1);
    }

    const { data, error } = await query;

    if (error) throw error;

    return { data: data as VacationRequest[], error: null };
  } catch (err) {
    logger.error('api.requests.get_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to fetch requests' 
    };
  }
}

/**
 * Create a new vacation request
 */
export async function createRequest(
  input: CreateRequestInput
): Promise<ApiResponse<VacationRequest>> {
  try {
    // Validate dates
    if (new Date(input.end_date) < new Date(input.start_date)) {
      throw new Error('End date must be after start date');
    }

    const { data, error } = await supabase
      .from('vacation_requests')
      .insert({
        organization_id: input.organization_id,
        employee_id: input.employee_id,
        start_date: input.start_date,
        end_date: input.end_date,
        type: input.type || 'paid',
        reason: input.reason || null,
        status: 'pending',
      })
      .select()
      .single();

    if (error) throw error;

    return { data: data as VacationRequest, error: null };
  } catch (err) {
    logger.error('api.requests.create_failed', { error: err });
    
    // Handle specific errors
    if (err instanceof Error) {
      if (err.message.includes('idx_no_overlap')) {
        return { data: null, error: 'You already have a request for these dates' };
      }
    }
    
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to create request' 
    };
  }
}

/**
 * Approve or deny a vacation request
 * Uses the database function for atomic operation
 */
export async function approveRequest(
  requestId: string,
  decision: 'approved' | 'denied',
  comment?: string
): Promise<ApiResponse<ApproveRequestResult>> {
  try {
    const { data, error } = await supabase.rpc('approve_vacation_request', {
      p_request_id: requestId,
      p_decision: decision,
      p_comment: comment || null,
    });

    if (error) throw error;

    const result = data as ApproveRequestResult;
    
    if (!result.success) {
      return { data: null, error: result.error || 'Approval failed' };
    }

    return { data: result, error: null };
  } catch (err) {
    logger.error('api.requests.approval_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to process approval' 
    };
  }
}

/**
 * Cancel a vacation request
 * Uses the database function for atomic operation
 */
export async function cancelRequest(
  requestId: string,
  reason?: string
): Promise<ApiResponse<CancelRequestResult>> {
  try {
    const { data, error } = await supabase.rpc('cancel_vacation_request', {
      p_request_id: requestId,
      p_reason: reason || null,
    });

    if (error) throw error;

    const result = data as CancelRequestResult;
    
    if (!result.success) {
      return { data: null, error: result.error || 'Cancellation failed' };
    }

    return { data: result, error: null };
  } catch (err) {
    logger.error('api.requests.cancel_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to cancel request' 
    };
  }
}

