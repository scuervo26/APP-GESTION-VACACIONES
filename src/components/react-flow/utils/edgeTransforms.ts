/**
 * Edge Transform Utilities
 *
 * Transform DepartmentRelation and hierarchical relationships to React Flow Edge format.
 *
 * @module components/react-flow/utils/edgeTransforms
 */

import type { DepartmentTreeNode } from '../../../types';
import type { DepartmentRelation } from '../../../types/canvas';
import type {
  DepartmentFlowEdge,
  HierarchicalFlowEdge,
  RelationFlowEdge,
} from '../../../types/react-flow';
import { flattenDepartmentTree } from './nodeTransforms';

/**
 * Create hierarchical edges from department tree structure.
 *
 * Primary source of truth: the tree's children arrays (matches what the sidebar shows).
 * Secondary fallback: parent_id field (catches any departments at root level that
 * have a parent_id pointing to an existing department).
 *
 * This ensures the canvas connections ALWAYS match the sidebar subdepartment list.
 */
export function createHierarchicalEdges(
  departments: DepartmentTreeNode[]
): HierarchicalFlowEdge[] {
  const edges: HierarchicalFlowEdge[] = [];
  const edgeSet = new Set<string>();

  function makeEdge(parentId: string, childId: string) {
    const edgeKey = `${parentId}->${childId}`;
    if (edgeSet.has(edgeKey)) return;
    edgeSet.add(edgeKey);
    edges.push({
      id: `hierarchical-${parentId}-${childId}`,
      type: 'hierarchical',
      source: parentId,
      target: childId,
      sourceHandle: 'bottom',
      targetHandle: 'top',
      data: {
        type: 'hierarchical',
      },
    });
  }

  // Primary: walk the tree structure (children arrays)
  function traverse(nodes: DepartmentTreeNode[], parentId: string | null) {
    for (const node of nodes) {
      if (parentId) {
        makeEdge(parentId, node.id);
      }
      if (node.children && node.children.length > 0) {
        traverse(node.children, node.id);
      }
    }
  }

  traverse(departments, null);

  // Secondary: check parent_id for any missed edges (e.g., flat departments
  // whose parent_id is set but weren't nested in the tree)
  const flatDepartments = flattenDepartmentTree(departments);
  const departmentIds = new Set(flatDepartments.map((d) => d.id));

  for (const dept of flatDepartments) {
    if (dept.parent_id && dept.parent_id !== dept.id && departmentIds.has(dept.parent_id)) {
      makeEdge(dept.parent_id, dept.id);
    }
  }

  return edges;
}

/**
 * Transform a single relation to a React Flow edge.
 *
 * Subordination: top-down flow (bottom-source → top) matching hierarchical direction.
 * Collaboration: bottom-to-bottom U-curve, visually distinct from hierarchy.
 */
export function relationToEdge(
  relation: DepartmentRelation,
  onDelete?: (relationId: string) => void
): RelationFlowEdge {
  const isSubordination = relation.relation_type === 'subordination';

  return {
    id: `relation-${relation.id}`,
    type: 'relation',
    source: relation.source_department_id,
    target: relation.target_department_id,
    sourceHandle: 'bottom-source',
    targetHandle: isSubordination ? 'top' : 'bottom',
    data: {
      type: relation.relation_type,
      relationId: relation.id,
      label: relation.label,
      color: relation.color,
      isBidirectional: relation.is_bidirectional,
      onDelete,
    },
  };
}

/**
 * Transform all relations to React Flow edges
 */
export function relationsToEdges(
  relations: DepartmentRelation[],
  onDelete?: (relationId: string) => void
): RelationFlowEdge[] {
  return relations.map((rel) => relationToEdge(rel, onDelete));
}

/**
 * Create all edges (hierarchical + relations).
 *
 * When a subordination relation exists for a parent→child pair, the RELATION
 * edge is preferred over the hierarchical edge. This is critical because
 * relation edges carry a relationId and onDelete callback, making them
 * deletable on the canvas. Hierarchical-only edges (no matching subordination
 * relation) are kept as non-deletable structural connections.
 */
export function createAllEdges(
  departments: DepartmentTreeNode[],
  relations: DepartmentRelation[],
  onDeleteRelation?: (relationId: string) => void
): DepartmentFlowEdge[] {
  const hierarchicalEdges = createHierarchicalEdges(departments);

  // Build set of source→target pairs covered by subordination relations
  const subordinationPairs = new Set(
    relations
      .filter((rel) => rel.relation_type === 'subordination')
      .map((rel) => `${rel.source_department_id}->${rel.target_department_id}`)
  );

  // Filter OUT hierarchical edges that have a matching subordination relation
  // (prefer the relation edge since it has delete capability)
  const filteredHierarchicalEdges = hierarchicalEdges.filter(
    (edge) => !subordinationPairs.has(`${edge.source}->${edge.target}`)
  );

  const relationEdges = relationsToEdges(relations, onDeleteRelation);

  return [...filteredHierarchicalEdges, ...relationEdges];
}

/**
 * Check if an edge is hierarchical
 */
export function isHierarchicalEdge(edge: DepartmentFlowEdge): edge is HierarchicalFlowEdge {
  return edge.type === 'hierarchical';
}

/**
 * Check if an edge is a relation
 */
export function isRelationEdge(edge: DepartmentFlowEdge): edge is RelationFlowEdge {
  return edge.type === 'relation';
}

/**
 * Get relation ID from edge (only for relation edges)
 */
export function getRelationIdFromEdge(edge: DepartmentFlowEdge): string | null {
  if (isRelationEdge(edge) && edge.data) {
    return edge.data.relationId;
  }
  return null;
}

/**
 * Find edge by relation ID
 */
export function findEdgeByRelationId(
  edges: DepartmentFlowEdge[],
  relationId: string
): RelationFlowEdge | undefined {
  return edges.find(
    (edge): edge is RelationFlowEdge =>
      isRelationEdge(edge) && edge.data?.relationId === relationId
  );
}

/**
 * Check if relation exists between two departments
 */
export function hasRelationBetween(
  relations: DepartmentRelation[],
  sourceId: string,
  targetId: string
): boolean {
  return relations.some(
    (rel) =>
      (rel.source_department_id === sourceId && rel.target_department_id === targetId) ||
      (rel.source_department_id === targetId && rel.target_department_id === sourceId)
  );
}

/**
 * Check if hierarchical relationship exists between two departments
 */
export function hasHierarchicalRelation(
  parentMap: Map<string, string | null>,
  sourceId: string,
  targetId: string
): boolean {
  return parentMap.get(sourceId) === targetId || parentMap.get(targetId) === sourceId;
}
