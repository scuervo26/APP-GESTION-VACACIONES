/**
 * Department Relations API
 *
 * API functions for managing non-hierarchical department relationships.
 *
 * @module lib/api/relations
 */

import { supabase } from '../supabaseClient';
import type {
  DepartmentRelation,
  CreateRelationInput,
} from '../../types/canvas';
import { logger } from '../../logger';

// =============================================================================
// TYPES
// =============================================================================

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

// =============================================================================
// API FUNCTIONS
// =============================================================================

/**
 * Get all department relations for the current organization
 */
export async function getDepartmentRelations(): Promise<
  ApiResponse<DepartmentRelation[]>
> {
  try {
    const { data, error } = await supabase.rpc('get_department_relations');

    if (error) throw error;

    return { data: data as DepartmentRelation[], error: null };
  } catch (err) {
    logger.error('api.relations.get_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to fetch department relations',
    };
  }
}

/**
 * Create a new department relation
 */
export async function createDepartmentRelation(
  input: CreateRelationInput
): Promise<ApiResponse<DepartmentRelation>> {
  try {
    const { data, error } = await supabase.rpc('create_department_relation', {
      p_source_id: input.source_department_id,
      p_target_id: input.target_department_id,
      p_relation_type: input.relation_type ?? 'collaboration',
      p_is_bidirectional: input.is_bidirectional ?? false,
      p_label: input.label ?? null,
      p_color: input.color ?? null,
    });

    if (error) throw error;

    // Refetch relations to get full data with department names
    const { data: relations, error: refetchError } = await getDepartmentRelations();
    if (refetchError || !relations) {
      return { data: data as DepartmentRelation, error: null };
    }

    const created = relations.find((r) => r.id === (data as { id: string }).id);
    return { data: created ?? (data as DepartmentRelation), error: null };
  } catch (err) {
    logger.error('api.relations.create_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to create department relation',
    };
  }
}

/**
 * Delete a department relation
 */
export async function deleteDepartmentRelation(
  relationId: string
): Promise<ApiResponse<boolean>> {
  try {
    const { data, error } = await supabase.rpc('delete_department_relation', {
      p_relation_id: relationId,
    });

    if (error) throw error;

    return { data: data as boolean, error: null };
  } catch (err) {
    logger.error('api.relations.delete_failed', { error: err });
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Failed to delete department relation',
    };
  }
}

