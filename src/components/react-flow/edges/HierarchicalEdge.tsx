/**
 * Hierarchical Edge Component
 *
 * Renders parent-child relationship edges with smooth bezier curves,
 * flowing from bottom-center of parent to top-center of child.
 *
 * @module components/react-flow/edges/HierarchicalEdge
 */

import { BaseEdge, type EdgeProps, getBezierPath } from '@xyflow/react';
import { memo } from 'react';
import { EDGE_STROKE_WIDTH, HIERARCHICAL_EDGE_COLOR } from '../../../lib/canvas/constants';
import type { HierarchicalFlowEdge } from '../../../types/react-flow';

export const HierarchicalEdge = memo(function HierarchicalEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
}: EdgeProps<HierarchicalFlowEdge>) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const strokeColor = selected ? 'hsl(var(--primary))' : HIERARCHICAL_EDGE_COLOR;

  return (
    <>
      {/* Subtle glow/shadow layer */}
      <BaseEdge
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 8 : 6,
          strokeLinecap: 'round',
          opacity: 0.1,
          filter: 'blur(4px)',
        }}
      />
      {/* Main edge path */}
      <BaseEdge
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? EDGE_STROKE_WIDTH + 1 : EDGE_STROKE_WIDTH,
          strokeLinecap: 'round',
          opacity: 0.85,
          transition: 'stroke 0.2s, stroke-width 0.2s, opacity 0.2s',
        }}
      />
    </>
  );
});
