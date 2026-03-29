/**
 * Node Transform Utilities
 *
 * Transform DepartmentTreeNode to React Flow Node format.
 *
 * @module components/react-flow/utils/nodeTransforms
 */

import type { DepartmentTreeNode } from '../../../types';
import type { DepartmentFlowNode, DepartmentNodeData } from '../../../types/react-flow';
import { NODE_WIDTH, NODE_HEIGHT } from '../../../lib/canvas/constants';

export interface TransformNodeOptions {
  onEdit: (department: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onSelect?: (department: DepartmentTreeNode) => void;
  isConnecting?: boolean;
  validTargetIds?: Set<string>;
  selectedId?: string;
}

/**
 * Flatten a department tree into a flat array
 */
export function flattenDepartmentTree(departments: DepartmentTreeNode[]): DepartmentTreeNode[] {
  const result: DepartmentTreeNode[] = [];

  function traverse(nodes: DepartmentTreeNode[]) {
    for (const node of nodes) {
      result.push(node);
      if (node.children && node.children.length > 0) {
        traverse(node.children);
      }
    }
  }

  traverse(departments);
  return result;
}

/**
 * Transform a single department to a React Flow node
 */
export function departmentToNode(
  department: DepartmentTreeNode,
  options: TransformNodeOptions
): DepartmentFlowNode {
  const { onEdit, onDelete, onAddChild, onSelect, isConnecting = false, validTargetIds } = options;

  const isValidTarget = validTargetIds?.has(department.id) ?? false;

  const data: DepartmentNodeData = {
    department,
    onEdit,
    onDelete,
    onAddChild,
    onSelect,
    isConnecting,
    isValidTarget,
  };

  return {
    id: department.id,
    type: 'department',
    position: {
      x: department.canvas_x ?? 0,
      y: department.canvas_y ?? 0,
    },
    data,
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
    selected: options.selectedId === department.id,
  };
}

/**
 * Transform all departments to React Flow nodes
 */
export function departmentsToNodes(
  departments: DepartmentTreeNode[],
  options: TransformNodeOptions
): DepartmentFlowNode[] {
  const flatDepartments = flattenDepartmentTree(departments);
  return flatDepartments.map((dept) => departmentToNode(dept, options));
}

/**
 * Update node data for connecting state
 */
export function updateNodesForConnecting(
  nodes: DepartmentFlowNode[],
  isConnecting: boolean,
  validTargetIds: Set<string>
): DepartmentFlowNode[] {
  return nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      isConnecting,
      isValidTarget: isConnecting && validTargetIds.has(node.id),
    },
  }));
}

/**
 * Check if a department has stored canvas position
 */
export function hasStoredPosition(department: DepartmentTreeNode): boolean {
  return department.canvas_x !== null && department.canvas_y !== null;
}

/**
 * Get departments that need auto-layout (no stored position)
 */
export function getDepartmentsNeedingLayout(departments: DepartmentTreeNode[]): DepartmentTreeNode[] {
  const flat = flattenDepartmentTree(departments);
  return flat.filter((dept) => !hasStoredPosition(dept));
}

/**
 * Build a map of department IDs to their parent IDs
 */
export function buildParentMap(departments: DepartmentTreeNode[]): Map<string, string | null> {
  const map = new Map<string, string | null>();

  function traverse(nodes: DepartmentTreeNode[], parentId: string | null) {
    for (const node of nodes) {
      map.set(node.id, parentId);
      if (node.children && node.children.length > 0) {
        traverse(node.children, node.id);
      }
    }
  }

  traverse(departments, null);
  return map;
}

/**
 * Build a map of department IDs to department objects
 */
export function buildDepartmentMap(
  departments: DepartmentTreeNode[]
): Map<string, DepartmentTreeNode> {
  const map = new Map<string, DepartmentTreeNode>();
  const flat = flattenDepartmentTree(departments);

  for (const dept of flat) {
    map.set(dept.id, dept);
  }

  return map;
}
