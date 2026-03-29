/**
 * Department Flow Hook
 *
 * Main orchestration hook for the React Flow department canvas.
 * Uses stable callback refs to prevent unnecessary layout recalculations,
 * and separates structural changes from interactive state updates.
 *
 * @module components/react-flow/hooks/useDepartmentFlow
 */

import type React from 'react';
import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  useNodesState,
  useEdgesState,
  type Connection,
  type NodeChange,
  type EdgeChange,
  type OnSelectionChangeParams,
  type Node,
  type Edge,
} from '@xyflow/react';
import type { DepartmentTreeNode } from '../../../types';
import type { DepartmentRelation } from '../../../types/canvas';
import type {
  DepartmentNodeData,
  PendingConnection,
  UseDepartmentFlowReturn,
} from '../../../types/react-flow';
import { departmentsToNodes, buildDepartmentMap, buildParentMap } from '../utils/nodeTransforms';
import { createAllEdges } from '../utils/edgeTransforms';
import { getLayoutedElements, getTreeLayoutedElements, allPositionsNull } from '../utils/layoutEngine';
import { calculateTreeLayout } from '../utils/treeLayout';
import { useConnectionValidation, getValidTargetIds } from './useConnectionValidation';
import { NODE_HEIGHT, VERTICAL_GAP } from '../../../lib/canvas/constants';

interface UseDepartmentFlowOptions {
  departments: DepartmentTreeNode[];
  relations: DepartmentRelation[];
  selectedId?: string;
  onSelect?: (department: DepartmentTreeNode) => void;
  onEdit: (department: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onDeleteRelation?: (relationId: string) => Promise<void>;
  onPositionChange?: (departmentId: string, x: number, y: number) => void;
}

export function useDepartmentFlow({
  departments,
  relations,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
  onAddChild,
  onDeleteRelation,
  onPositionChange,
}: UseDepartmentFlowOptions): UseDepartmentFlowReturn {
  // React Flow state - use base Node/Edge types for hooks
  const [nodes, setNodes, onNodesChangeBase] = useNodesState<Node<DepartmentNodeData>>([]);
  const [edges, setEdges, onEdgesChangeBase] = useEdgesState<Edge>([]);

  // Selection state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  // Connection state
  const [pendingConnection, setPendingConnection] = useState<PendingConnection | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectingSourceId, setConnectingSourceId] = useState<string | null>(null);

  // Validation
  const { isValidConnection } = useConnectionValidation({ departments, relations });

  // Build lookup maps
  const departmentMap = useMemo(() => buildDepartmentMap(departments), [departments]);
  const parentMap = useMemo(() => buildParentMap(departments), [departments]);

  // Get valid targets for connecting
  const validTargetIds = useMemo(() => {
    if (!connectingSourceId) return new Set<string>();
    return getValidTargetIds(connectingSourceId, departments, relations, parentMap);
  }, [connectingSourceId, departments, relations, parentMap]);

  // =========================================================================
  // Stable callback refs — prevent layout recalculation on callback changes
  // =========================================================================
  const onEditRef = useRef(onEdit);
  const onDeleteRef = useRef(onDelete);
  const onAddChildRef = useRef(onAddChild);
  const onSelectRef = useRef(onSelect);
  const onDeleteRelationRef = useRef(onDeleteRelation);
  const onPositionChangeRef = useRef(onPositionChange);
  const edgesRef = useRef(edges);
  const nodesRef = useRef<Node<DepartmentNodeData>[]>([]);

  onEditRef.current = onEdit;
  onDeleteRef.current = onDelete;
  onAddChildRef.current = onAddChild;
  onSelectRef.current = onSelect;
  onDeleteRelationRef.current = onDeleteRelation;
  onPositionChangeRef.current = onPositionChange;
  edgesRef.current = edges;

  // Stable wrappers (referentially constant across renders)
  const stableOnEdit = useCallback(
    (d: DepartmentTreeNode) => onEditRef.current(d), []
  );
  const stableOnDelete = useCallback(
    (id: string) => onDeleteRef.current(id), []
  );
  const stableOnAddChild = useCallback(
    (pid: string) => onAddChildRef.current(pid), []
  );
  const stableOnSelect = useCallback(
    (d: DepartmentTreeNode) => onSelectRef.current?.(d), []
  );
  const stableOnDeleteRelation = useCallback(
    (id: string) => { onDeleteRelationRef.current?.(id); }, []
  );

  // =========================================================================
  // Effect 1: Structural changes — rebuild nodes + edges + layout
  // Only fires when departments or relations data actually changes.
  // Preserves existing node positions to prevent jumps on drag or new nodes.
  // =========================================================================
  useEffect(() => {
    const initialNodes = departmentsToNodes(departments, {
      onEdit: stableOnEdit,
      onDelete: stableOnDelete,
      onAddChild: stableOnAddChild,
      onSelect: stableOnSelect,
      isConnecting: false,
      validTargetIds: new Set<string>(),
      selectedId: undefined,
    });

    const initialEdges = createAllEdges(
      departments,
      relations,
      stableOnDeleteRelation
    );

    // Calculate layout positions (used for initial load, reset, or new nodes)
    const isFullReset = allPositionsNull(departments);
    const { nodes: layoutedNodes } = isFullReset
      ? getTreeLayoutedElements(initialNodes, initialEdges, departments)
      : getLayoutedElements(initialNodes, initialEdges, departments);

    const isInitialLoad = nodesRef.current.length === 0;

    if (isInitialLoad || isFullReset) {
      // Apply full calculated layout on first load or after reset
      nodesRef.current = layoutedNodes;
      setNodes(layoutedNodes);
    } else {
      // Preserve positions for existing nodes; only position new ones
      const currentPositionMap = new Map<string, { x: number; y: number }>(
        nodesRef.current.map((n) => [n.id, n.position])
      );

      const finalNodes = layoutedNodes.map((node) => {
        const existingPos = currentPositionMap.get(node.id);
        if (existingPos) {
          return { ...node, position: existingPos };
        }
        // New node — position near its parent if possible
        const nodeParentId = parentMap.get(node.id);
        const parentPos = nodeParentId ? currentPositionMap.get(nodeParentId) : undefined;
        if (parentPos) {
          return {
            ...node,
            position: {
              x: parentPos.x,
              y: parentPos.y + NODE_HEIGHT + VERTICAL_GAP,
            },
          };
        }
        // Fallback: use calculated layout position
        return node;
      });

      nodesRef.current = finalNodes;
      setNodes(finalNodes);
    }

    setEdges(initialEdges);
  }, [
    departments,
    relations,
    parentMap,
    stableOnEdit,
    stableOnDelete,
    stableOnAddChild,
    stableOnSelect,
    stableOnDeleteRelation,
    setNodes,
    setEdges,
  ]);

  // =========================================================================
  // Effect 2: Interactive state — update node data in-place (no layout recalc)
  // Fires on selection change, connection start/end, etc.
  // =========================================================================
  useEffect(() => {
    setNodes((nds) =>
      nds.map((node) => ({
        ...node,
        data: {
          ...node.data,
          isConnecting,
          isValidTarget: isConnecting && validTargetIds.has(node.id),
        },
        selected: node.id === selectedId,
      }))
    );
  }, [isConnecting, validTargetIds, selectedId, setNodes]);

  // =========================================================================
  // Event handlers
  // =========================================================================

  // Handle node changes — keep nodesRef in sync during drags so that
  // if Effect 1 fires mid-drag it won't snap nodes to stale positions.
  const onNodesChange = useCallback(
    (changes: NodeChange<Node<DepartmentNodeData>>[]) => {
      onNodesChangeBase(changes);
      if (changes.some((c) => c.type === 'position')) {
        setNodes((current) => {
          nodesRef.current = current;
          return current;
        });
      }
    },
    [onNodesChangeBase, setNodes]
  );

  // Handle edge changes — intercept relation edge removals to route through API
  const onEdgesChange = useCallback(
    (changes: EdgeChange<Edge>[]) => {
      const filteredChanges: EdgeChange<Edge>[] = [];

      for (const change of changes) {
        if (change.type === 'remove') {
          const edgeToRemove = edgesRef.current.find((e) => e.id === change.id);
          if (edgeToRemove?.type === 'relation' && (edgeToRemove.data as Record<string, unknown>)?.relationId) {
            onDeleteRelationRef.current?.((edgeToRemove.data as Record<string, unknown>).relationId as string);
            continue;
          }
        }
        filteredChanges.push(change);
      }

      if (filteredChanges.length > 0) {
        onEdgesChangeBase(filteredChanges);
      }
    },
    [onEdgesChangeBase]
  );

  // Handle connection creation
  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;

      // Get department names for modal
      const sourceDept = departmentMap.get(connection.source);
      const targetDept = departmentMap.get(connection.target);

      if (!sourceDept || !targetDept) return;

      // Set pending connection to open modal
      setPendingConnection({
        sourceId: connection.source,
        sourceName: sourceDept.name,
        targetId: connection.target,
        targetName: targetDept.name,
      });

      setIsConnecting(false);
      setConnectingSourceId(null);
    },
    [departmentMap]
  );

  // Handle node drag stop — update nodesRef so positions survive structural changes
  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node<DepartmentNodeData>) => {
      nodesRef.current = nodesRef.current.map((n) =>
        n.id === node.id ? { ...n, position: node.position } : n
      );
      onPositionChangeRef.current?.(node.id, node.position.x, node.position.y);
    },
    []
  );

  // Handle selection change
  const onSelectionChange = useCallback(
    ({ nodes: selectedNodes, edges: selectedEdges }: OnSelectionChangeParams) => {
      const typedNodes = selectedNodes as Node<DepartmentNodeData>[];
      const typedEdges = selectedEdges as Edge[];

      if (typedNodes.length > 0) {
        const selectedNode = typedNodes[0];
        setSelectedNodeId(selectedNode.id);
        setSelectedEdgeId(null);

        const dept = departmentMap.get(selectedNode.id);
        if (dept) {
          onSelectRef.current?.(dept);
        }
      } else if (typedEdges.length > 0) {
        setSelectedNodeId(null);
        setSelectedEdgeId(typedEdges[0].id);
      } else {
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
      }
    },
    [departmentMap]
  );

  // Handle connection start
  const onConnectStart = useCallback(
    (_event: React.MouseEvent | React.TouchEvent, params: { nodeId: string | null }) => {
      if (params.nodeId) {
        setIsConnecting(true);
        setConnectingSourceId(params.nodeId);
      }
    },
    []
  );

  // Handle connection end
  const onConnectEnd = useCallback(() => {
    setIsConnecting(false);
    setConnectingSourceId(null);
  }, []);

  // Animate nodes to tree layout positions (used during reset)
  const animateToTreeLayout = useCallback(() => {
    const positions = calculateTreeLayout(departments);
    setNodes((nds) => {
      const updated = nds.map((node) => {
        const pos = positions.get(node.id);
        return pos ? { ...node, position: pos } : node;
      });
      nodesRef.current = updated;
      return updated;
    });
  }, [departments, setNodes]);

  return {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    isValidConnection,
    selectedNodeId,
    selectedEdgeId,
    pendingConnection,
    setPendingConnection,
    onNodeDragStop,
    onSelectionChange,
    onConnectStart,
    onConnectEnd,
    animateToTreeLayout,
  };
}
