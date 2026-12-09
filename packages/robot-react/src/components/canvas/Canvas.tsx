import { createContext, useContext, useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { cx, useAnimationFrame, useElementSize, useRegistry, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';

const css = `
.fwc-canvas {
  display: inline-block;
  width: 400px;
  height: 300px;
}
.fwc-canvas > canvas {
  display: block;
  width: 100%;
  height: 100%;
}
`;

/** What a canvas object's draw function gets. */
export interface CanvasDrawApi {
  canvas: HTMLCanvasElement;
  /** The context to draw with. It's saved before and restored after each object draws. */
  ctx: CanvasRenderingContext2D;
  domRect: DOMRect;
}

export type CanvasDraw = (api: CanvasDrawApi) => void;

interface DrawEntry {
  draw: CanvasDraw;
  zIndex: number;
}

type Register = (id: string, entry: { current: DrawEntry }) => () => void;

const CanvasContext = createContext<Register | null>(null);

/**
 * Draws on the Canvas or CanvasGroup this component is inside of, every frame.
 * Objects with a higher `zIndex` draw later, on top.
 */
export function useCanvasDraw(draw: CanvasDraw, zIndex = 0): void {
  const register = useContext(CanvasContext);
  const id = useId();
  const entry = useRef<DrawEntry>({ draw, zIndex });
  entry.current = { draw, zIndex };
  useEffect(() => register?.(id, entry), [register, id]);
}

/** Draws registered objects in z-index order, each between save() and restore(). */
function drawEntries(entries: Iterable<{ current: DrawEntry }>, api: CanvasDrawApi) {
  const sorted = [...entries].sort((a, b) => a.current.zIndex - b.current.zIndex);
  for (const entry of sorted) {
    api.ctx.save();
    api.ctx.beginPath();
    entry.current.draw(api);
    api.ctx.restore();
  }
}

/** Applies a [x, y, rotation in degrees counter-clockwise] transform about an origin. */
export function applyTransform(
  ctx: CanvasRenderingContext2D,
  transform: readonly number[] | null | undefined,
  transformOrigin: readonly number[] | null | undefined,
  originOffset: [number, number] = [0, 0],
) {
  const [, , rotation = 0] = transform ?? [0, 0, 0];
  const [ox = 0, oy = 0] = transformOrigin ?? [0, 0];
  const x = ox + originOffset[0];
  const y = oy + originOffset[1];
  ctx.translate(x, y);
  ctx.rotate(-(rotation * Math.PI) / 180);
  ctx.translate(-x, -y);
}

export interface CanvasProps extends StyleProps {
  /** The drawing's width in canvas pixels; its height follows the element's proportions. Defaults to the element's size. */
  width?: number;
  /** The color behind everything. */
  backgroundColor?: string;
  /** The objects to draw: CanvasRect, CanvasText and the rest, or components that use useCanvasDraw. */
  children?: ReactNode;
}

/** A canvas that draws its child objects every frame. */
export function Canvas({ width, backgroundColor = 'black', children, className, style }: CanvasProps) {
  useStyles('canvas', css);
  const [rootRef, size] = useElementSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { entries, register } = useRegistry<{ current: DrawEntry }>();
  const background = useRef(backgroundColor);
  background.current = backgroundColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0) return;
    if (typeof width === 'number') {
      canvas.width = width;
      canvas.height = (width * size.height) / size.width;
    } else {
      canvas.width = size.width;
      canvas.height = size.height;
    }
  }, [size, width]);

  useAnimationFrame(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.fillStyle = background.current;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    drawEntries(entries.current.values(), { canvas, ctx, domRect: canvas.getBoundingClientRect() });
  });

  return (
    <div ref={rootRef} className={cx('fwc-canvas', className)} style={style}>
      <canvas ref={canvasRef} />
      <CanvasContext.Provider value={register}>{children}</CanvasContext.Provider>
    </div>
  );
}

export interface CanvasGroupProps {
  /** Move and rotate the group: [x, y, rotation in degrees counter-clockwise]. */
  transform?: readonly number[];
  /** The point the group rotates about. */
  transformOrigin?: readonly number[];
  /** Groups and objects with a higher z-index draw on top. */
  zIndex?: number;
  /** The objects in the group. */
  children?: ReactNode;
}

/** Objects on a Canvas that move and rotate together. */
export function CanvasGroup({ transform = [0, 0, 0], transformOrigin = [0, 0], zIndex = 0, children }: CanvasGroupProps) {
  const { entries, register } = useRegistry<{ current: DrawEntry }>();
  useCanvasDraw((api) => {
    const [x = 0, y = 0] = transform;
    api.ctx.translate(x, y);
    applyTransform(api.ctx, transform, transformOrigin);
    drawEntries(entries.current.values(), api);
  }, zIndex);
  return <CanvasContext.Provider value={register}>{children}</CanvasContext.Provider>;
}

export default Canvas;
