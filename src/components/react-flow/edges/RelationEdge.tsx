/**
 * Relation Edge Component
 *
 * Renders collaboration/subordination relationship edges with labels, arrows,
 * and a delete button centered on the edge midpoint.
 *
 * @module components/react-flow/edges/RelationEdge
 */

import { BaseEdge, EdgeLabelRenderer, type EdgeProps, getBezierPath } from '@xyflow/react';
import { motion } from 'framer-motion';
import type React from 'react';
import { memo, useCallback } from 'react';
import {
  EDGE_STROKE_WIDTH,
  RELATION_COLORS,
  SELECTED_EDGE_COLOR,
} from '../../../lib/canvas/constants';
import type { DepartmentRelationType } from '../../../types/canvas';
import type { RelationEdgeData, RelationFlowEdge } from '../../../types/react-flow';

export const RelationEdge = memo(function RelationEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<RelationFlowEdge>) {
  const edgeData = data as RelationEdgeData | undefined;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const edgeColor = selected
    ? SELECTED_EDGE_COLOR
    : edgeData?.color ||
      RELATION_COLORS[edgeData?.type as DepartmentRelationType] ||
      RELATION_COLORS.collaboration;

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (edgeData?.onDelete && edgeData?.relationId) {
        edgeData.onDelete(edgeData.relationId);
      }
    },
    [edgeData]
  );

  // Arrow marker for non-bidirectional edges
  const angle = Math.atan2(targetY - sourceY, targetX - sourceX);
  const arrowSize = 8;
  const arrowX1 = targetX - arrowSize * Math.cos(angle - Math.PI / 6);
  const arrowY1 = targetY - arrowSize * Math.sin(angle - Math.PI / 6);
  const arrowX2 = targetX - arrowSize * Math.cos(angle + Math.PI / 6);
  const arrowY2 = targetY - arrowSize * Math.sin(angle + Math.PI / 6);

  return (
    <>
      {/* Main edge path */}
      <BaseEdge
        path={edgePath}
        style={{
          stroke: edgeColor,
          strokeWidth: selected ? EDGE_STROKE_WIDTH + 1 : EDGE_STROKE_WIDTH,
          transition: 'stroke 0.2s, stroke-width 0.2s',
        }}
      />

      {/* Arrow marker for directional edges */}
      {!edgeData?.isBidirectional && (
        <polygon
          points={`${targetX},${targetY} ${arrowX1},${arrowY1} ${arrowX2},${arrowY2}`}
          fill={edgeColor}
          className="pointer-events-none"
          style={{ transition: 'fill 0.2s' }}
        />
      )}

      {/* Edge label + delete button — single container centered on edge midpoint */}
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan pointer-events-none"
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          <div className="flex flex-col items-center gap-1">
            {edgeData?.label && (
              <div
                className="px-2 py-1 text-xs rounded border bg-background whitespace-nowrap"
                style={{
                  borderColor: selected ? SELECTED_EDGE_COLOR : 'hsl(var(--border))',
                  fontWeight: selected ? 600 : 400,
                }}
              >
                {edgeData.label}
              </div>
            )}

            {selected && edgeData?.onDelete && (
              <motion.div
                className="pointer-events-auto"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
              >
                <button
                  className="flex items-center justify-center w-6 h-6 rounded-full bg-destructive text-white hover:brightness-110 transition-all shadow-md"
                  onClick={handleDelete}
                  onMouseDown={(e) => e.stopPropagation()}
                  title="Eliminar relaci&#243;n"
                >
                  <svg
                    className="w-3 h-3"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path d="M2 2L10 10M10 2L2 10" strokeLinecap="round" />
                  </svg>
                </button>
              </motion.div>
            )}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
