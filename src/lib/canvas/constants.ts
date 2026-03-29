/**
 * Canvas Constants
 *
 * Shared constants for the department canvas visualization.
 *
 * @module lib/canvas/constants
 */

import type { DepartmentRelationType } from '../../types/canvas';

// =============================================================================
// NODE DIMENSIONS
// =============================================================================

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 110;
export const HORIZONTAL_GAP = 50;
export const VERTICAL_GAP = 80;

// =============================================================================
// ANIMATION SETTINGS
// =============================================================================

/** CSS transition duration for node repositioning (ms) */
export const RESET_ANIMATION_DURATION = 500;

/** Total delay before cleanup: animation + buffer (ms) */
export const RESET_ANIMATION_DELAY = 600;

// =============================================================================
// ZOOM SETTINGS
// =============================================================================

export const ZOOM_MIN = 0.3;
export const ZOOM_MAX = 2.5;

// =============================================================================
// EDGE SETTINGS
// =============================================================================

export const EDGE_STROKE_WIDTH = 2;

// =============================================================================
// COLORS
// =============================================================================

export const RELATION_COLORS: Record<DepartmentRelationType, string> = {
  subordination: '#94a3b8',
  collaboration: '#3b82f6',
};

export const HIERARCHICAL_EDGE_COLOR = '#94a3b8';
export const SELECTED_EDGE_COLOR = '#2563eb';
export const VALID_CONNECTION_COLOR = '#22c55e';

// =============================================================================
// RELATION LABELS
// =============================================================================

export const RELATION_LABELS: Record<DepartmentRelationType, string> = {
  subordination: 'Subordinación',
  collaboration: 'Colaboración',
};
