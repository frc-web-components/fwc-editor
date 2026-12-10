import { useMemo } from 'react';
import { hasChildren, useNTTree } from './ntTree.js';
import type { NTNode } from './ntTree.js';
import { cx, num, useElementSize, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-mechanism2d {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  width: 300px;
  height: 300px;
}
.fwc-mechanism2d > svg {
  display: block;
}
`;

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

export interface Mechanism2dProps extends StyleProps {
  /** The background color. */
  backgroundColor?: string;
  /** The mechanism's width and height, in the units of its lengths. */
  dims?: readonly [number, number] | readonly number[];
  /** The ligaments to draw, from useMechanism2dRoots. */
  roots?: readonly Mechanism2dRoot[];
}

function Line({ line, scale }: { line: Mechanism2dLine; scale: number }) {
  const length = scale * num(line.length, 1);
  const angle = (num(line.angle) * Math.PI) / 180;
  const x = Math.cos(angle) * length;
  const y = -Math.sin(angle) * length;
  return (
    <>
      <line stroke={line.color} strokeWidth={Math.max(1, (num(line.weight, 1) * 2) / 3)} x1={0} y1={0} x2={x} y2={y} />
      <g style={{ transform: `translate(${x}px, ${y}px) rotate(${-num(line.angle)}deg)` }}>
        {line.children.map((child, i) => (
          <Line key={i} line={child} scale={scale} />
        ))}
      </g>
    </>
  );
}

/** A WPILib Mechanism2d: ligaments drawn as lines on a background. */
export function Mechanism2d({ backgroundColor = '#000020', dims = [3, 3], roots = [], className, style }: Mechanism2dProps) {
  useStyles('mechanism2d', css);
  const [ref, size] = useElementSize<HTMLDivElement>();
  const mechWidth = num(dims[0], 3) || 3;
  const mechHeight = num(dims[1], 3) || 3;

  // The largest box with the mechanism's proportions that fits.
  let width = size.width;
  let height = (mechHeight / mechWidth) * size.width;
  if (height > size.height) {
    width = (mechWidth / mechHeight) * size.height;
    height = size.height;
  }
  const scale = width / mechWidth;

  return (
    <div ref={ref} className={cx('fwc-mechanism2d', className)} style={style}>
      <svg style={{ width, height, background: backgroundColor }}>
        {roots.map((root, i) => (
          <g key={i} style={{ transform: `translate(${num(root.x) * scale}px, ${height - (num(root.y) / mechHeight) * height}px)` }}>
            {root.children.map((line, j) => (
              <Line key={j} line={line} scale={scale} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default Mechanism2d;

function getLines(node: NTNode): Mechanism2dLine[] {
  return Object.values(node.children)
    .filter((child) => hasChildren(child) && child.children['.type']?.value === 'line')
    .map((child) => ({
      angle: num(child.children.angle?.value, 0),
      color: typeof child.children.color?.value === 'string' ? (child.children.color.value as string) : '#ffffff',
      length: num(child.children.length?.value, 1),
      weight: num(child.children.weight?.value, 1),
      children: getLines(child),
    }));
}

/** Reads the ligaments of a WPILib Mechanism2d, such as "/SmartDashboard/Arm", for <Mechanism2d roots>. */
export function useMechanism2dRoots(key: string): Mechanism2dRoot[] {
  const tree = useNTTree(key);
  return useMemo(
    () =>
      Object.values(tree.children)
        .filter(hasChildren)
        .map((root) => ({
          x: num(root.children.x?.value, 0),
          y: num(root.children.y?.value, 0),
          children: getLines(root),
        })),
    [tree],
  );
}
