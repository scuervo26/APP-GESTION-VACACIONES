/**
 * Employees API
 * 
 * Typed API functions for employee operations.
 * Provides CRUD operations, manager assignment, and department transfers.
 * 
 * @module lib/api/employees
 */

import { supabase } from '../supabaseClient';
import { Employee, VacationBalance, Department, Role, Invitation, Organization } from '../../types';
import { logger } from '../../logger';

// ============================================================================
// TYPES
// ============================================================================

export interface UpdateEmployeeInput {
  full_name?: string;
  role?: Role;
  department_id?: string | null;
  manager_employee_id?: string | null;
  is_active?: boolean;
  can_invite?: boolean;
}

export interface GetEmployeesOptions {
  departmentId?: string;
  managerId?: string;
  role?: Role | Role[];
  isActive?: boolean;
  limit?: number;
  search?: string;
  includeBalances?: boolean;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

// ============================================================================
// EMPLOYEE CRUD
// ============================================================================

/**
 * Get employees with optional filters
 */
export async function getEmployees(
  options: GetEmployeesOptions = {}
): Promise<ApiResponse<Employee[]>> {
  try {
    const selectFields = options.includeBalances
      ? `*, department:departments(id, name), manager:employees!manager_employee_id(id, full_name), balances:vacation_balances(*)`
      : `*, department:departments(id, name), manager:employees!manager_employee_id(id, full_name)`;

    let query = supabase
      .from('employees')
      .select(selectFields)
      .order('full_name', { ascending: true });

    // Apply filters
    if (options.departmentId) {
      query = query.eq('department_id', options.departmentId);
    }

    if (options.managerId) {
      query = query.eq('manager_employee_id', options.managerId);
    }

    if (options.role) {
      if (Array.isArray(options.role)) {
        query = query.in('role', options.role);
      } else {
        query = query.eq('role', options.role);
      }
    }

    if (options.isActive !== undefined) {
      query = query.eq('is_active', options.isActive);
    }

    if (options.search) {
      query = query.or(`full_name.ilike.%${options.search}%,email.ilike.%${options.search}%`);
    }

    if (options.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;

    if (error) throw error;

    return { data: data as unknown as Employee[], error: null };
  } catch (err) {
    logger.error('api.employees.get_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to fetch employees' 
    };
  }
}

/**
 * Update an employee
 */
export async function updateEmployee(
  employeeId: string,
  input: UpdateEmployeeInput
): Promise<ApiResponse<Employee>> {
  try {
    const { data, error } = await supabase
      .from('employees')
      .update(input)
      .eq('id', employeeId)
      .select(`
        *,
        department:departments(id, name),
        manager:employees!manager_employee_id(id, full_name)
      `)
      .single();

    if (error) throw error;

    return { data: data as Employee, error: null };
  } catch (err) {
    logger.error('api.employees.update_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to update employee' 
    };
  }
}

/**
 * Deactivate an employee (soft delete)
 */
export async function deactivateEmployee(
  employeeId: string
): Promise<ApiResponse<Employee>> {
  return updateEmployee(employeeId, { is_active: false });
}

// ============================================================================
// DEPARTMENT OPERATIONS
// ============================================================================

/**
 * Get all departments
 */
export async function getDepartments(): Promise<ApiResponse<Department[]>> {
  try {
    const { data, error } = await supabase
      .from('departments')
      .select('*')
      .order('name', { ascending: true });

    if (error) throw error;

    return { data: data as Department[], error: null };
  } catch (err) {
    logger.error('api.employees.get_departments_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to fetch departments' 
    };
  }
}

// ============================================================================
// VACATION BALANCE
// ============================================================================

/**
 * Get vacation balance for an employee
 */
export async function getVacationBalance(
  employeeId: string,
  year?: number
): Promise<ApiResponse<VacationBalance>> {
  try {
    const targetYear = year || new Date().getFullYear();

    const { data, error } = await supabase
      .from('vacation_balances')
      .select('*')
      .eq('employee_id', employeeId)
      .eq('year', targetYear)
      .single();

    if (error) throw error;

    return { data: data as VacationBalance, error: null };
  } catch (err) {
    logger.error('api.employees.get_balance_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Vacation balance not found' 
    };
  }
}

/**
 * Update vacation balance (admin only)
 */
export async function updateVacationBalance(
  employeeId: string,
  year: number,
  totalDays: number,
  organizationId: string
): Promise<ApiResponse<VacationBalance>> {
  try {
    const { data, error } = await supabase
      .from('vacation_balances')
      .upsert({
        organization_id: organizationId,
        employee_id: employeeId,
        year: year,
        total_days: totalDays,
      }, {
        onConflict: 'employee_id,year',
      })
      .select()
      .single();

    if (error) throw error;

    return { data: data as VacationBalance, error: null };
  } catch (err) {
    logger.error('api.employees.update_balance_failed', { error: err });
    return { 
      data: null, 
      error: err instanceof Error ? err.message : 'Failed to update balance' 
    };
  }
}

// ============================================================================
// ROLE MANAGEMENT
// ============================================================================

// ==========================================================================
// ORGANIZATIONS & INVITATIONS
// ==========================================================================

export interface CreateOrganizationInput {
  name: string;
  defaultVacationDays?: number;
}

export interface CreateOrganizationResult {
  organization_id: string;
  employee_id: string;
}

export interface CreateInvitationInput {
  role?: Role;
  department_id?: string | null;
  email?: string | null;
  can_invite?: boolean;
  expires_in_days?: number;
}

export interface CreateInvitationResult {
  invitation_id: string;
  invite_token: string;
  expires_at: string;
}

export interface AcceptInvitationResult {
  organization_id: string;
  employee_id: string;
  role: Role;
}

export async function createOrganization(
  input: CreateOrganizationInput
): Promise<ApiResponse<CreateOrganizationResult>> {
  try {
    const { data, error } = await supabase.rpc('create_organization', {
      p_name: input.name,
      p_default_vacation_days: input.defaultVacationDays ?? 22,
    });

    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('Organization creation returned no data');
    }

    return { data: data[0] as CreateOrganizationResult, error: null };
  } catch (err) {
    logger.error('api.employees.create_organization_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to create organization',
    };
  }
}

export async function createInvitation(
  input: CreateInvitationInput
): Promise<ApiResponse<CreateInvitationResult>> {
  try {
    const { data, error } = await supabase.rpc('create_invitation', {
      p_role: input.role ?? 'employee',
      p_department_id: input.department_id ?? null,
      p_email: input.email ?? null,
      p_can_invite: input.can_invite ?? false,
      p_expires_in_days: input.expires_in_days ?? 7,
    });

    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('Invitation creation returned no data');
    }

    return { data: data[0] as CreateInvitationResult, error: null };
  } catch (err) {
    logger.error('api.employees.create_invitation_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to create invitation',
    };
  }
}

export async function acceptInvitation(token: string): Promise<ApiResponse<AcceptInvitationResult>> {
  try {
    const { data, error } = await supabase.rpc('accept_invitation', {
      p_token: token,
    });

    if (error) throw error;

    return { data: (data && data[0]) as AcceptInvitationResult, error: null };
  } catch (err) {
    logger.error('api.employees.accept_invitation_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to accept invitation',
    };
  }
}

export async function revokeInvitation(invitationId: string): Promise<ApiResponse<boolean>> {
  try {
    const { data, error } = await supabase.rpc('revoke_invitation', {
      p_invitation_id: invitationId,
    });

    if (error) throw error;

    return { data: data as boolean, error: null };
  } catch (err) {
    logger.error('api.employees.revoke_invitation_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to revoke invitation',
    };
  }
}

export async function transferOrganizationOwnership(
  newOwnerEmployeeId: string
): Promise<ApiResponse<boolean>> {
  try {
    const { data, error } = await supabase.rpc('transfer_organization_ownership', {
      p_new_owner_employee_id: newOwnerEmployeeId,
    });

    if (error) throw error;

    return { data: data as boolean, error: null };
  } catch (err) {
    logger.error('api.employees.transfer_ownership_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to transfer ownership',
    };
  }
}

export async function getInvitations(): Promise<ApiResponse<Invitation[]>> {
  try {
    const { data, error } = await supabase
      .from('invitations')
      .select(`
        *,
        department:departments(id, name),
        inviter:employees!invited_by_employee_id(id, full_name, email)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return { data: data as Invitation[], error: null };
  } catch (err) {
    logger.error('api.employees.get_invitations_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to fetch invitations',
    };
  }
}

export async function updateOrganizationName(
  organizationId: string,
  name: string
): Promise<ApiResponse<Organization>> {
  try {
    const { data, error } = await supabase
      .from('organizations')
      .update({ name })
      .eq('id', organizationId)
      .select()
      .single();

    if (error) throw error;

    return { data: data as Organization, error: null };
  } catch (err) {
    logger.error('api.employees.update_organization_failed', { error: err });
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to update organization',
    };
  }
}
