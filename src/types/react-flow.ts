/**
 * React Flow Types
 *
 * TypeScript definitions for React Flow integration with department canvas.
 *
 * @module types/react-flow
 */

import type { Connection, Edge, Node } from '@xyflow/react';
import type React from 'react';
import type { DepartmentTreeNode } from '../types';
import type { DepartmentRelation, DepartmentRelationType } from './canvas';

// =============================================================================
// NODE TYPES
// =============================================================================

export interface DepartmentNodeData extends Record<string, unknown> {
  department: DepartmentTreeNode;
  onEdit: (department: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onSelect?: (department: DepartmentTreeNode) => void;
  isConnecting: boolean;
  isValidTarget: boolean;
}

export type DepartmentFlowNode = Node<DepartmentNodeData, 'department'>;

// =============================================================================
// EDGE TYPES
// =============================================================================

export interface HierarchicalEdgeData extends Record<string, unknown> {
  type: 'hierarchical';
}

export interface RelationEdgeData extends Record<string, unknown> {
  type: DepartmentRelationType;
  relationId: string;
  label?: string | null;
  color?: string | null;
  isBidirectional: boolean;
  onDelete?: (relationId: string) => void;
}

export type HierarchicalFlowEdge = Edge<HierarchicalEdgeData, 'hierarchical'>;
export type RelationFlowEdge = Edge<RelationEdgeData, 'relation'>;
export type DepartmentFlowEdge = HierarchicalFlowEdge | RelationFlowEdge;

// =============================================================================
// CONNECTION TYPES
// =============================================================================

export interface PendingConnection {
  sourceId: string;
  sourceName: string;
  targetId: string;
  targetName: string;
}

export interface ConnectionValidation {
  isValid: boolean;
  reason?: string;
}

// =============================================================================
// LAYOUT TYPES
// =============================================================================

export interface LayoutOptions {
  direction: 'TB' | 'LR' | 'BT' | 'RL';
  nodeWidth: number;
  nodeHeight: number;
  horizontalGap: number;
  verticalGap: number;
}

export interface LayoutResult {
  nodes: DepartmentFlowNode[];
  edges: DepartmentFlowEdge[];
}

// =============================================================================
// FLOW STATE TYPES
// =============================================================================

export interface DepartmentFlowState {
  nodes: DepartmentFlowNode[];
  edges: DepartmentFlowEdge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  isConnecting: boolean;
  pendingConnection: PendingConnection | null;
}

// =============================================================================
// PROPS TYPES
// =============================================================================

export interface DepartmentFlowProps {
  departments: DepartmentTreeNode[];
  relations: DepartmentRelation[];
  selectedId?: string;
  onSelect?: (department: DepartmentTreeNode) => void;
  onEdit: (department: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string | null) => void;
  onCreateRelation: (input: {
    source_department_id: string;
    target_department_id: string;
    relation_type?: DepartmentRelationType;
    is_bidirectional?: boolean;
    label?: string;
    color?: string;
  }) => Promise<void>;
  onDeleteRelation: (relationId: string) => Promise<void>;
  onPositionChange?: (departmentId: string, x: number, y: number) => void;
  onResetAllPositions?: () => Promise<void>;
  onBackgroundClick?: () => void;
  className?: string;
}

// =============================================================================
// HOOK RETURN TYPES
// =============================================================================

export interface UseDepartmentFlowReturn {
  nodes: import('@xyflow/react').Node<DepartmentNodeData>[];
  edges: import('@xyflow/react').Edge[];
  onNodesChange: (
    changes: import('@xyflow/react').NodeChange<import('@xyflow/react').Node<DepartmentNodeData>>[]
  ) => void;
  onEdgesChange: (
    changes: import('@xyflow/react').EdgeChange<import('@xyflow/react').Edge>[]
  ) => void;
  onConnect: (connection: Connection) => void;
  isValidConnection: (connection: Connection) => boolean;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  pendingConnection: PendingConnection | null;
  setPendingConnection: (connection: PendingConnection | null) => void;
  onNodeDragStop: (
    event: React.MouseEvent,
    node: import('@xyflow/react').Node<DepartmentNodeData>
  ) => void;
  onSelectionChange: (params: {
    nodes: import('@xyflow/react').Node<DepartmentNodeData>[];
    edges: import('@xyflow/react').Edge[];
  }) => void;
  onConnectStart: (
    event: React.MouseEvent | React.TouchEvent,
    params: { nodeId: string | null }
  ) => void;
  onConnectEnd: () => void;
  animateToTreeLayout: () => void;
}

export interface UseAutoLayoutReturn {
  getLayoutedElements: (
    nodes: DepartmentFlowNode[],
    edges: DepartmentFlowEdge[],
    options?: Partial<LayoutOptions>
  ) => LayoutResult;
  applyStoredPositions: (
    nodes: DepartmentFlowNode[],
    departments: DepartmentTreeNode[]
  ) => DepartmentFlowNode[];
}

export interface UseConnectionValidationReturn {
  isValidConnection: (connection: Connection) => boolean;
  validateConnectionPreview: (sourceId: string, targetId: string | null) => ConnectionValidation;
}
