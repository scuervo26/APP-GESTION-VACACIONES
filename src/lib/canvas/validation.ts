/**
 * Canvas Validation
 *
 * Validation logic for canvas connections and operations.
 *
 * @module lib/canvas/validation
 */

import type { DepartmentRelationType } from '../../types/canvas';

// =============================================================================
// RELATION TYPE DEFAULTS
// =============================================================================

/**
 * Get recommended relation settings based on type
 */
export function getRelationDefaults(
  relationType: DepartmentRelationType
): {
  isBidirectional: boolean;
} {
  switch (relationType) {
    case 'subordination':
      return { isBidirectional: false };
    case 'collaboration':
      return { isBidirectional: true };
    default:
      return { isBidirectional: false };
  }
}
