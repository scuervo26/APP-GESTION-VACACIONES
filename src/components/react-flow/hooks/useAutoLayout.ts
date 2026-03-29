/**
 * Auto Layout Hook
 *
 * Provides Dagre-based auto-layout functionality for React Flow.
 *
 * @module components/react-flow/hooks/useAutoLayout
 */

import { useCallback } from 'react';
import type { DepartmentTreeNode } from '../../../types';
import type {
  DepartmentFlowNode,
  DepartmentFlowEdge,
  LayoutOptions,
  UseAutoLayoutReturn,
} from '../../../types/react-flow';
import {
  calculateDagreLayout,
  applyStoredPositions,
} from '../utils/layoutEngine';

interface UseAutoLayoutOptions {
  departments: DepartmentTreeNode[];
}

export function useAutoLayout({ departments }: UseAutoLayoutOptions): UseAutoLayoutReturn {
  /**
   * Get layouted elements with Dagre calculation
   */
  const getLayoutedElements = useCallback(
    (
      nodes: DepartmentFlowNode[],
      edges: DepartmentFlowEdge[],
      options?: Partial<LayoutOptions>
    ) => {
      // Calculate base layout using Dagre
      const layoutedNodes = calculateDagreLayout(nodes, edges, options);

      // Apply stored positions where available
      const finalNodes = applyStoredPositions(layoutedNodes, departments);

      return {
        nodes: finalNodes,
        edges,
      };
    },
    [departments]
  );

  /**
   * Apply stored positions from departments to nodes
   */
  const applyStoredPositionsToNodes = useCallback(
    (nodes: DepartmentFlowNode[]): DepartmentFlowNode[] => {
      return applyStoredPositions(nodes, departments);
    },
    [departments]
  );

  return {
    getLayoutedElements,
    applyStoredPositions: applyStoredPositionsToNodes,
  };
}
