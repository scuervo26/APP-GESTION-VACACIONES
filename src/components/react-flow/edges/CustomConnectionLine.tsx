/**
 * Custom Connection Line Component
 *
 * Renders the preview line during connection drag operations.
 *
 * @module components/react-flow/edges/CustomConnectionLine
 */

import React from 'react';
import { getBezierPath, type ConnectionLineComponentProps } from '@xyflow/react';
import { VALID_CONNECTION_COLOR } from '../../../lib/canvas/constants';

interface CustomConnectionLineProps extends ConnectionLineComponentProps {
  isValidTarget?: boolean;
}

export function CustomConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
  fromPosition,
  toPosition,
}: CustomConnectionLineProps) {
  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    targetX: toX,
    targetY: toY,
    sourcePosition: fromPosition,
    targetPosition: toPosition,
  });

  return (
    <g>
      {/* Glow effect */}
      <path
        d={path}
        fill="none"
        stroke={VALID_CONNECTION_COLOR}
        strokeWidth={6}
        strokeOpacity={0.2}
        strokeLinecap="round"
      />
      {/* Main line */}
      <path
        d={path}
        fill="none"
        stroke={VALID_CONNECTION_COLOR}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray="8 4"
        className="animate-dash"
      />
      {/* Target indicator */}
      <circle cx={toX} cy={toY} r={6} fill={VALID_CONNECTION_COLOR} fillOpacity={0.3} />
      <circle cx={toX} cy={toY} r={3} fill={VALID_CONNECTION_COLOR} />
    </g>
  );
}
