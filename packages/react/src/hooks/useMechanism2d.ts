import { useMemo } from 'react';
import { tableKey } from './publish.js';
import { hasChildren, useNTTree } from './useNTTree.js';
import type { NTNode } from './useNTTree.js';
import { num, str } from './values.js';

/** A ligament: a line from the end of its parent, with more ligaments attached to its end. */
export interface Mechanism2dLine {
  /** Degrees counter-clockwise from the parent's direction. */
  angle: number;
  color: string;
  /** In the mechanism's units. */
  length: number;
  weight: number;
  children: Mechanism2dLine[];
}

/** Where a chain of ligaments starts, in the mechanism's units from the bottom left. */
export interface Mechanism2dRoot {
  x: number;
  y: number;
  children: Mechanism2dLine[];
}

export interface Mechanism2dState {
  /** Whether the robot has published the mechanism. */
  exists: boolean;
  /** The mechanism's width and height, in the units of its lengths. */
  dims: readonly [width: number, height: number];
  backgroundColor: string;
  /** Where each chain of ligaments starts, with its ligaments. */
  roots: Mechanism2dRoot[];
}

function getLines(node: NTNode): Mechanism2dLine[] {
  return Object.values(node.children)
    .filter((child) => hasChildren(child) && child.children['.type']?.value === 'line')
    .map((child) => ({
      angle: num(child.children.angle?.value),
      color: str(child.children.color?.value, '#ffffff'),
      length: num(child.children.length?.value, 1),
      weight: num(child.children.weight?.value, 1),
      children: getLines(child),
    }));
}

function getRoot(node: NTNode): Mechanism2dRoot {
  // WPILib 2027 publishes a root's position as one [x, y] topic, and 2026 as an x and a y.
  const position = node.children.position?.value;
  const [x, y] = Array.isArray(position) ? position : [node.children.x?.value, node.children.y?.value];
  return { x: num(x), y: num(y), children: getLines(node) };
}

/**
 * A WPILib Mechanism2d, such as "/SmartDashboard/Arm" or, in WPILib 2027, "/Telemetry/Arm".
 * For the Mechanism2d component: `<Mechanism2d {...mechanism} />`.
 */
export function useMechanism2d(key: string): Mechanism2dState {
  const tree = useNTTree(tableKey(key));
  return useMemo(() => {
    const dims = tree.children.dims?.value;
    const [width, height] = Array.isArray(dims) ? dims : [];
    return {
      exists: Array.isArray(dims),
      dims: [num(width, 3), num(height, 3)],
      backgroundColor: str(tree.children.backgroundColor?.value, '#000020'),
      roots: Object.values(tree.children).filter(hasChildren).map(getRoot),
    };
  }, [tree]);
}

/** Only the ligaments of a WPILib Mechanism2d, for `<Mechanism2d roots>`. useMechanism2d also has its size and color. */
export function useMechanism2dRoots(key: string): Mechanism2dRoot[] {
  return useMechanism2d(key).roots;
}
