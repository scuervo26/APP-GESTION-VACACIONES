/**
 * Departments API
 *
 * Typed API functions for department operations including hierarchy management.
 *
 * @module lib/api/departments
 */

import { supabase } from '../supabaseClient';
import type {
  Department,
  DepartmentTreeNode,
  TransferEmployeeResult,
} from '../../types';
import { logger } from '../../logger';

// ============================================================================
// TYPES (API-specific types not in types.ts)
// ============================================================================

export type { DepartmentTreeNode, TransferEmployeeResult };

export interface CreateDepartmentInput {
  name: string;
  description?: string;
  parent_id?: string | null;
}

export interface UpdateDepartmentInput {
  name?: string;
  description?: string;
  parent_id?: string | null;
  clear_parent?: boolean;
}

export interface DepartmentEmployee {
  id: string;
  email: string;
  full_name: string;
  role: string;
  department_id: string | null;
  department_name: string | null;
  is_active: boolean;
  hire_date: string;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

// ============================================================================
// TREE HELPERS
// ============================================================================

/**
 * Build a nested tree structure from flat department list (internal helper)
 */
function buildDepartmentTree(
  departments: DepartmentTreeNode[]
): DepartmentTreeNode[] {
  const map = new Map<string, DepartmentTreeNode>();
  const roots: DepartmentTreeNode[] = [];

  // Create map with children arrays
  for (const dept of departments) {
    map.set(dept.id, { ...dept, children: [] });
  }

  // Build tree
  for (const dept of departments) {
    const node = map.get(dept.id)!;
    if (dept.parent_id && map.has(dept.parent_id)) {
      map.get(dept.parent_id)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

// ============================================================================
// TREE QUERY FUNCTIONS
// ============================================================================

/**
 * Get full department tree with employee counts (flat list ordered by path) (internal)
 * Use getNestedDepartmentTree() for external use
 */
async function getDepartmentTree(): Promise<
  ApiResponse<DepartmentTreeNode[]>
> {
  try {
    const { data, error } = await supabase.rpc('get_department_tree');

    if (error) throw error;

    return { data: data as DepartmentTreeNode[], error: null };
  } catch (err) {
    logger.error('api.departments.get_tree_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to fetch department tree',
    };
  }
}

/**
 * Get nested department tree (convenience wrapper)
 */
export async function getNestedDepartmentTree(): Promise<
  ApiResponse<DepartmentTreeNode[]>
> {
  const result = await getDepartmentTree();
  if (result.error || !result.data) return result;

  return {
    data: buildDepartmentTree(result.data),
    error: null,
  };
}

// ============================================================================
// DEPARTMENT CRUD
// ============================================================================

/**
 * Create a new department
 */
export async function createDepartment(
  input: CreateDepartmentInput
): Promise<ApiResponse<Department>> {
  try {
    const { data, error } = await supabase.rpc('create_department', {
      p_name: input.name,
      p_description: input.description ?? null,
      p_parent_id: input.parent_id ?? null,
    });

    if (error) throw error;

    const result = data as Department[] | null;
    return { data: result?.[0] ?? null, error: null };
  } catch (err) {
    logger.error('api.departments.create_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to create department',
    };
  }
}

/**
 * Update a department
 */
export async function updateDepartment(
  departmentId: string,
  input: UpdateDepartmentInput
): Promise<ApiResponse<Department>> {
  try {
    const { data, error } = await supabase.rpc('update_department', {
      p_department_id: departmentId,
      p_name: input.name ?? null,
      p_description: input.description ?? null,
      p_parent_id: input.parent_id ?? null,
      p_clear_parent: input.clear_parent ?? false,
    });

    if (error) throw error;

    const result = data as Department[] | null;
    return { data: result?.[0] ?? null, error: null };
  } catch (err) {
    logger.error('api.departments.update_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to update department',
    };
  }
}

/**
 * Delete a department
 */
export async function deleteDepartment(
  departmentId: string
): Promise<ApiResponse<boolean>> {
  try {
    const { data, error } = await supabase.rpc('delete_department', {
      p_department_id: departmentId,
    });

    if (error) throw error;

    return { data: data as boolean, error: null };
  } catch (err) {
    logger.error('api.departments.delete_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to delete department',
    };
  }
}

// ============================================================================
// EMPLOYEE MANAGEMENT
// ============================================================================

/**
 * Transfer employee to a department (or remove from department if null)
 */
export async function transferEmployeeToDepartment(
  employeeId: string,
  departmentId: string | null
): Promise<ApiResponse<TransferEmployeeResult>> {
  try {
    const { data, error } = await supabase.rpc(
      'transfer_employee_to_department',
      {
        p_employee_id: employeeId,
        p_department_id: departmentId,
      }
    );

    if (error) throw error;

    const result = data as TransferEmployeeResult;
    if (!result.success) {
      return { data: null, error: 'Transfer failed' };
    }

    return { data: result, error: null };
  } catch (err) {
    logger.error('api.departments.transfer_employee_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to transfer employee',
    };
  }
}

/**
 * Get employees in a department (optionally including subtree)
 */
export async function getDepartmentEmployees(
  departmentId: string,
  includeSubtree: boolean = false
): Promise<ApiResponse<DepartmentEmployee[]>> {
  try {
    const { data, error } = await supabase.rpc('get_department_employees', {
      p_department_id: departmentId,
      p_include_subtree: includeSubtree,
    });

    if (error) throw error;

    return { data: data as DepartmentEmployee[], error: null };
  } catch (err) {
    logger.error('api.departments.get_employees_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to fetch department employees',
    };
  }
}

// ============================================================================
// CANVAS POSITION MANAGEMENT
// ============================================================================

export interface UpdatePositionInput {
  x: number;
  y: number;
}

/**
 * Update a department's canvas position
 */
export async function updateDepartmentPosition(
  departmentId: string,
  position: UpdatePositionInput
): Promise<ApiResponse<boolean>> {
  try {
    const { data, error } = await supabase.rpc('update_department_position', {
      p_department_id: departmentId,
      p_canvas_x: position.x,
      p_canvas_y: position.y,
    });

    if (error) throw error;

    return { data: data as boolean, error: null };
  } catch (err) {
    logger.error('api.departments.update_position_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to update department position',
    };
  }
}

/**
 * Reset all department positions in the organization to auto-calculated layout
 */
export async function resetAllDepartmentPositions(): Promise<ApiResponse<number>> {
  try {
    const { data, error } = await supabase.rpc('reset_all_department_positions');

    if (error) throw error;

    return { data: data as number, error: null };
  } catch (err) {
    logger.error('api.departments.reset_all_positions_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to reset all department positions',
    };
  }
}
