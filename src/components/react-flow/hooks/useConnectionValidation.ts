/**
 * Connection Validation Hook
 *
 * Provides connection validation logic for React Flow.
 *
 * @module components/react-flow/hooks/useConnectionValidation
 */

import type { Connection } from '@xyflow/react';
import { useCallback, useMemo } from 'react';
import type { DepartmentTreeNode } from '../../../types';
import type { DepartmentRelation } from '../../../types/canvas';
import type {
  ConnectionValidation,
  UseConnectionValidationReturn,
} from '../../../types/react-flow';
import { hasHierarchicalRelation, hasRelationBetween } from '../utils/edgeTransforms';
import { buildParentMap } from '../utils/nodeTransforms';

interface UseConnectionValidationOptions {
  departments: DepartmentTreeNode[];
  relations: DepartmentRelation[];
}

export function useConnectionValidation({
  departments,
  relations,
}: UseConnectionValidationOptions): UseConnectionValidationReturn {
  // Build parent map for hierarchical relationship checking
  const parentMap = useMemo(() => buildParentMap(departments), [departments]);

  /**
   * Validate a connection between two nodes
   */
  const validateConnection = useCallback(
    (sourceId: string, targetId: string): ConnectionValidation => {
      // Rule 1: Cannot connect to self
      if (sourceId === targetId) {
        return {
          isValid: false,
          reason: 'Cannot connect department to itself',
        };
      }

      // Rule 2: Cannot duplicate hierarchical relationship
      if (hasHierarchicalRelation(parentMap, sourceId, targetId)) {
        return {
          isValid: false,
          reason: 'These departments are already connected hierarchically',
        };
      }

      // Rule 3: Cannot duplicate relation of any type between same pair
      if (hasRelationBetween(relations, sourceId, targetId)) {
        return {
          isValid: false,
          reason: 'A relation already exists between these departments',
        };
      }

      return { isValid: true };
    },
    [parentMap, relations]
  );

  /**
   * Check if a React Flow connection is valid
   */
  const isValidConnection = useCallback(
    (connection: Connection): boolean => {
      if (!connection.source || !connection.target) {
        return false;
      }
      return validateConnection(connection.source, connection.target).isValid;
    },
    [validateConnection]
  );

  /**
   * Validate connection preview during drag
   */
  const validateConnectionPreview = useCallback(
    (sourceId: string, targetId: string | null): ConnectionValidation => {
      if (!targetId) {
        return { isValid: false };
      }
      return validateConnection(sourceId, targetId);
    },
    [validateConnection]
  );

  return {
    isValidConnection,
    validateConnectionPreview,
  };
}

/**
 * Get all valid target IDs for a source department
 */
export function getValidTargetIds(
  sourceId: string,
  departments: DepartmentTreeNode[],
  relations: DepartmentRelation[],
  parentMap: Map<string, string | null>
): Set<string> {
  const validTargets = new Set<string>();

  function traverse(nodes: DepartmentTreeNode[]) {
    for (const node of nodes) {
      // Skip self
      if (node.id === sourceId) {
        if (node.children) traverse(node.children);
        continue;
      }

      // Check if valid target
      const hasHierarchy = hasHierarchicalRelation(parentMap, sourceId, node.id);
      const hasExistingRelation = hasRelationBetween(relations, sourceId, node.id);

      if (!hasHierarchy && !hasExistingRelation) {
        validTargets.add(node.id);
      }

      if (node.children) {
        traverse(node.children);
      }
    }
  }

  traverse(departments);
  return validTargets;
}
