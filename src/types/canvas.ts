/**
 * Canvas Types
 *
 * Types for department relations and canvas configuration.
 * Note: React Flow-specific types are in types/react-flow.ts
 *
 * @module types/canvas
 */

// =============================================================================
// RELATION TYPES
// =============================================================================

export type DepartmentRelationType = 'subordination' | 'collaboration';

export interface DepartmentRelation {
  id: string;
  source_department_id: string;
  source_department_name: string;
  target_department_id: string;
  target_department_name: string;
  relation_type: DepartmentRelationType;
  is_bidirectional: boolean;
  label: string | null;
  color: string | null;
  created_at: string;
}

export interface CreateRelationInput {
  source_department_id: string;
  target_department_id: string;
  relation_type?: DepartmentRelationType;
  is_bidirectional?: boolean;
  label?: string;
  color?: string;
}



