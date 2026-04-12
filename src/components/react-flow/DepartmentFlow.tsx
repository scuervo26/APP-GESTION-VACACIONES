/**
 * Department Flow Component
 *
 * Main React Flow wrapper for the department canvas visualization.
 *
 * @module components/react-flow/DepartmentFlow
 */

import {
  Background,
  BackgroundVariant,
  type EdgeTypes,
  MiniMap,
  type NodeTypes,
  ReactFlow,
} from '@xyflow/react';
import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import '@xyflow/react/dist/style.css';

import { ZOOM_MAX, ZOOM_MIN } from '../../lib/canvas/constants';
import { cn } from '../../lib/utils';
import type { DepartmentFlowProps } from '../../types/react-flow';
import { RelationModal } from '../canvas/modals/RelationModal';
import { FlowControls } from './controls/FlowControls';
import { CustomConnectionLine } from './edges/CustomConnectionLine';
import { HierarchicalEdge } from './edges/HierarchicalEdge';
import { RelationEdge } from './edges/RelationEdge';
import { useDepartmentFlow } from './hooks/useDepartmentFlow';
import { DepartmentNode } from './nodes/DepartmentNode';

// Define custom node types
const nodeTypes: NodeTypes = {
  department: DepartmentNode,
};

// Define custom edge types
const edgeTypes: EdgeTypes = {
  hierarchical: HierarchicalEdge,
  relation: RelationEdge,
};

export function DepartmentFlow({
  departments,
  relations,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
  onAddChild,
  onCreateRelation,
  onDeleteRelation,
  onPositionChange,
  onResetAllPositions,
  onBackgroundClick,
  className,
}: DepartmentFlowProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    isValidConnection,
    pendingConnection,
    setPendingConnection,
    onNodeDragStop,
    onSelectionChange,
    onConnectStart,
    onConnectEnd,
    animateToTreeLayout,
  } = useDepartmentFlow({
    departments,
    relations,
    selectedId,
    onSelect,
    onEdit,
    onDelete,
    onAddChild,
    onDeleteRelation,
    onPositionChange,
  });

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingConnection(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setPendingConnection]);

  // Handle relation modal close
  const handleModalClose = useCallback(() => {
    setPendingConnection(null);
  }, [setPendingConnection]);

  // Handle relation creation
  const handleRelationSave = useCallback(
    async (input: Parameters<typeof onCreateRelation>[0]) => {
      try {
        await onCreateRelation(input);
        setPendingConnection(null);
      } catch {
        // Error is handled by the parent component (shows toast/notification)
        // Keep modal open so user can retry
      }
    },
    [onCreateRelation, setPendingConnection]
  );

  return (
    <div ref={containerRef} className={cn('w-full h-full overflow-hidden', className)}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart as never}
        onConnectEnd={onConnectEnd}
        onNodeDragStop={onNodeDragStop}
        onSelectionChange={onSelectionChange}
        onPaneClick={onBackgroundClick}
        isValidConnection={isValidConnection as never}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionLineComponent={CustomConnectionLine}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={ZOOM_MIN}
        maxZoom={ZOOM_MAX}
        defaultEdgeOptions={{
          animated: false,
        }}
        proOptions={{ hideAttribution: true }}
        selectNodesOnDrag={false}
        selectionOnDrag={false}
        panOnDrag
        zoomOnScroll={true}
        zoomOnDoubleClick={false}
        deleteKeyCode={['Delete', 'Backspace']}
        className="!cursor-grab active:!cursor-grabbing"
      >
        <Background
          id="grid-dots"
          variant={BackgroundVariant.Dots}
          gap={28}
          size={2}
          color="#94a3b8"
        />
        <MiniMap
          nodeColor={() => 'hsl(var(--primary))'}
          maskColor="hsl(var(--background) / 0.8)"
          className="!bg-background/80 !backdrop-blur-sm !border !bottom-[120px] !left-[10px]"
          position="bottom-left"
          zoomable
          pannable
        />
        <FlowControls
          onResetLayout={onResetAllPositions}
          onAnimateToTreeLayout={animateToTreeLayout}
          containerRef={containerRef as React.RefObject<HTMLDivElement>}
        />
      </ReactFlow>

      {/* Relation Modal */}
      {pendingConnection && (
        <RelationModal
          isOpen={true}
          onClose={handleModalClose}
          onSave={handleRelationSave}
          sourceDepartmentId={pendingConnection.sourceId}
          sourceDepartmentName={pendingConnection.sourceName}
          targetDepartmentId={pendingConnection.targetId}
          targetDepartmentName={pendingConnection.targetName}
        />
      )}
    </div>
  );
}

// Skeleton loader for DepartmentFlow
export function DepartmentFlowSkeleton() {
  return (
    <div className="w-full h-full overflow-hidden flex items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-muted-foreground">
        <div className="w-10 h-10 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        <span className="text-sm">Cargando diagrama...</span>
      </div>
    </div>
  );
}
