/**
 * Layout Engine
 *
 * Dagre-based and custom tree layout calculation for department flow.
 *
 * @module components/react-flow/utils/layoutEngine
 */

import dagre from 'dagre';
import {
  HORIZONTAL_GAP,
  NODE_HEIGHT,
  NODE_WIDTH,
  VERTICAL_GAP,
} from '../../../lib/canvas/constants';
import type { DepartmentTreeNode } from '../../../types';
import type {
  DepartmentFlowEdge,
  DepartmentFlowNode,
  LayoutOptions,
} from '../../../types/react-flow';
import { calculateTreeLayout } from './treeLayout';

const DEFAULT_LAYOUT_OPTIONS: LayoutOptions = {
  direction: 'TB',
  nodeWidth: NODE_WIDTH,
  nodeHeight: NODE_HEIGHT,
  horizontalGap: HORIZONTAL_GAP,
  verticalGap: VERTICAL_GAP,
};

/**
 * Calculate layout positions using Dagre
 */
export function calculateDagreLayout(
  nodes: DepartmentFlowNode[],
  edges: DepartmentFlowEdge[],
  options: Partial<LayoutOptions> = {}
): DepartmentFlowNode[] {
  const opts = { ...DEFAULT_LAYOUT_OPTIONS, ...options };

  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  dagreGraph.setGraph({
    rankdir: opts.direction,
    nodesep: opts.horizontalGap,
    ranksep: opts.verticalGap,
    marginx: 50,
    marginy: 50,
  });

  // Add nodes to graph
  for (const node of nodes) {
    dagreGraph.setNode(node.id, {
      width: opts.nodeWidth,
      height: opts.nodeHeight,
    });
  }

  // Add edges to graph (only hierarchical for layout)
  for (const edge of edges) {
    if (edge.type === 'hierarchical') {
      dagreGraph.setEdge(edge.source, edge.target);
    }
  }

  // Calculate layout
  dagre.layout(dagreGraph);

  // Apply calculated positions to nodes
  return nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    if (nodeWithPosition) {
      return {
        ...node,
        position: {
          x: nodeWithPosition.x - opts.nodeWidth / 2,
          y: nodeWithPosition.y - opts.nodeHeight / 2,
        },
      };
    }
    return node;
  });
}

/**
 * Apply stored positions from database, falling back to calculated positions
 */
export function applyStoredPositions(
  layoutedNodes: DepartmentFlowNode[],
  departments: DepartmentTreeNode[]
): DepartmentFlowNode[] {
  const departmentMap = new Map<string, DepartmentTreeNode>();

  function buildMap(nodes: DepartmentTreeNode[]) {
    for (const node of nodes) {
      departmentMap.set(node.id, node);
      if (node.children) {
        buildMap(node.children);
      }
    }
  }
  buildMap(departments);

  return layoutedNodes.map((node) => {
    const dept = departmentMap.get(node.id);
    if (dept && dept.canvas_x !== null && dept.canvas_y !== null) {
      return {
        ...node,
        position: {
          x: dept.canvas_x,
          y: dept.canvas_y,
        },
      };
    }
    return node;
  });
}

/**
 * Get layouted elements with position overrides
 */
export function getLayoutedElements(
  nodes: DepartmentFlowNode[],
  edges: DepartmentFlowEdge[],
  departments: DepartmentTreeNode[],
  options?: Partial<LayoutOptions>
): { nodes: DepartmentFlowNode[]; edges: DepartmentFlowEdge[] } {
  // Calculate base layout using Dagre
  const layoutedNodes = calculateDagreLayout(nodes, edges, options);

  // Apply stored positions where available
  const finalNodes = applyStoredPositions(layoutedNodes, departments);

  return {
    nodes: finalNodes,
    edges,
  };
}

/**
 * Check if ALL departments have null positions (i.e., a reset just happened)
 */
export function allPositionsNull(departments: DepartmentTreeNode[]): boolean {
  function check(nodes: DepartmentTreeNode[]): boolean {
    for (const node of nodes) {
      if (node.canvas_x !== null || node.canvas_y !== null) {
        return false;
      }
      if (node.children && !check(node.children)) {
        return false;
      }
    }
    return true;
  }
  return departments.length > 0 && check(departments);
}

/**
 * Get layouted elements using the custom org-chart tree algorithm.
 * Used after reset when all positions are null.
 */
export function getTreeLayoutedElements(
  nodes: DepartmentFlowNode[],
  edges: DepartmentFlowEdge[],
  departments: DepartmentTreeNode[]
): { nodes: DepartmentFlowNode[]; edges: DepartmentFlowEdge[] } {
  const positions = calculateTreeLayout(departments);

  const layoutedNodes = nodes.map((node) => {
    const pos = positions.get(node.id);
    if (pos) {
      return { ...node, position: pos };
    }
    return node;
  });

  return { nodes: layoutedNodes, edges };
}
