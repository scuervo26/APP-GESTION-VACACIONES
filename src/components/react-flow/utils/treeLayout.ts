/**
 * Tree Layout Algorithm
 *
 * Custom org-chart layout that produces a classic hierarchical tree:
 * root at top, children fanning out below, parents centered above children.
 *
 * Uses two passes:
 * 1. Bottom-up: calculate subtree widths
 * 2. Top-down: assign positions (parent centered above children)
 *
 * @module components/react-flow/utils/treeLayout
 */

import {
  HORIZONTAL_GAP,
  NODE_HEIGHT,
  NODE_WIDTH,
  VERTICAL_GAP,
} from '../../../lib/canvas/constants';
import type { DepartmentTreeNode } from '../../../types';

const MARGIN = 50;
const ROOT_GAP = HORIZONTAL_GAP * 2;

interface SubtreeInfo {
  width: number;
  node: DepartmentTreeNode;
  children: SubtreeInfo[];
}

/**
 * Bottom-up pass: calculate the width each subtree needs
 */
function calculateSubtreeInfo(node: DepartmentTreeNode): SubtreeInfo {
  const children = (node.children ?? []).map(calculateSubtreeInfo);

  if (children.length === 0) {
    return { width: NODE_WIDTH, node, children };
  }

  const childrenTotalWidth =
    children.reduce((sum, c) => sum + c.width, 0) + (children.length - 1) * HORIZONTAL_GAP;

  return {
    width: Math.max(NODE_WIDTH, childrenTotalWidth),
    node,
    children,
  };
}

/**
 * Top-down pass: assign x/y positions to each node within its allocated space
 */
function positionSubtree(
  info: SubtreeInfo,
  left: number,
  level: number,
  positions: Map<string, { x: number; y: number }>
): void {
  const y = MARGIN + level * (NODE_HEIGHT + VERTICAL_GAP);
  const centerX = left + info.width / 2;
  const nodeX = centerX - NODE_WIDTH / 2;

  positions.set(info.node.id, { x: nodeX, y });

  if (info.children.length === 0) return;

  const childrenTotalWidth =
    info.children.reduce((sum, c) => sum + c.width, 0) +
    (info.children.length - 1) * HORIZONTAL_GAP;

  let childLeft = centerX - childrenTotalWidth / 2;

  for (const child of info.children) {
    positionSubtree(child, childLeft, level + 1, positions);
    childLeft += child.width + HORIZONTAL_GAP;
  }
}

/**
 * Calculate a classic org-chart tree layout for all departments.
 *
 * Multiple root trees are placed side by side with extra gap between them.
 */
export function calculateTreeLayout(
  departments: DepartmentTreeNode[]
): Map<string, { x: number; y: number }> {
  if (departments.length === 0) return new Map();

  const rootInfos = departments.map(calculateSubtreeInfo);

  const totalWidth =
    rootInfos.reduce((sum, r) => sum + r.width, 0) + (rootInfos.length - 1) * ROOT_GAP;

  const positions = new Map<string, { x: number; y: number }>();
  let currentLeft = MARGIN;

  // Center trees so the layout's midpoint sits at x=0
  const offsetX = -(totalWidth / 2);

  for (const rootInfo of rootInfos) {
    positionSubtree(rootInfo, offsetX + (currentLeft - MARGIN), 0, positions);
    currentLeft += rootInfo.width + ROOT_GAP;
  }

  return positions;
}
