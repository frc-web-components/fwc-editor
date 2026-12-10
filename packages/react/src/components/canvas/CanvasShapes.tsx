import { useMemo } from 'react';
import { getPoses } from '../field/units.js';
import { num } from '../util.js';
import { applyTransform, useCanvasDraw } from './Canvas.js';

export type XOrigin = 'left' | 'center' | 'right';
export type YOrigin = 'top' | 'center' | 'bottom';

interface ShapeProps {
  /** From 0, invisible, to 1, opaque. */
  opacity?: number;
  /** Move and rotate the shape: [x, y, rotation in degrees counter-clockwise]. */
  transform?: readonly number[];
  /** The point the shape rotates about. */
  transformOrigin?: readonly number[];
  /** Shapes with a higher z-index draw on top. */
  zIndex?: number;
}

interface FilledShapeProps extends ShapeProps {
  /** Where the shape is, in canvas pixels. */
  origin?: readonly [number, number] | readonly number[];
  /** The outline's color. No outline if it isn't set. */
  strokeColor?: string;
  /** The outline's width. */
  strokeWidth?: number;
  /** The fill color. No fill if it's empty. */
  fillColor?: string;
  /** Which point of the shape `origin` is: [horizontal, vertical]. */
  drawOrigin?: readonly [XOrigin, YOrigin];
}

function setStyles(ctx: CanvasRenderingContext2D, { opacity = 1, fillColor, strokeColor, strokeWidth = 2 }: FilledShapeProps) {
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
  if (fillColor) ctx.fillStyle = fillColor;
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
  }
}

function fillAndStroke(ctx: CanvasRenderingContext2D, { fillColor, strokeColor }: FilledShapeProps) {
  if (fillColor) ctx.fill();
  if (strokeColor) ctx.stroke();
}

/** Moves `origin` so the shape's center lands where `drawOrigin` says `origin` is. */
function centerOf(origin: readonly number[], drawOrigin: readonly [XOrigin, YOrigin], halfWidth: number, halfHeight: number): [number, number] {
  let [x = 0, y = 0] = origin.map((n) => num(n));
  const [xOrigin, yOrigin] = drawOrigin;
  if (xOrigin === 'left') x += halfWidth;
  else if (xOrigin === 'right') x -= halfWidth;
  if (yOrigin === 'top') y += halfHeight;
  else if (yOrigin === 'bottom') y -= halfHeight;
  return [x, y];
}

export interface CanvasCircleProps extends FilledShapeProps {
  /** The radius, in canvas pixels. */
  radius?: number;
  /** Where the arc starts, in degrees counter-clockwise from the right. */
  startAngle?: number;
  /** Where the arc ends, in degrees counter-clockwise from the right. */
  endAngle?: number;
}

/** A circle, or an arc of one, on a Canvas. */
export function CanvasCircle(props: CanvasCircleProps) {
  const {
    origin = [0, 0],
    radius = 10,
    startAngle = 0,
    endAngle = 360,
    fillColor = 'gray',
    transform = [0, 0, 0],
    transformOrigin = [0, 0],
    drawOrigin = ['center', 'center'],
    zIndex = 0,
  } = props;
  useCanvasDraw(({ ctx }) => {
    const styles = { ...props, fillColor };
    setStyles(ctx, styles);
    const [x, y] = centerOf(origin, drawOrigin, radius, radius);
    ctx.translate(x + num(transform[0]), y + num(transform[1]));
    applyTransform(ctx, transform, transformOrigin);
    ctx.beginPath();
    ctx.arc(0, 0, radius, (-startAngle * Math.PI) / 180, (-endAngle * Math.PI) / 180, true);
    fillAndStroke(ctx, styles);
  }, zIndex);
  return null;
}

export interface CanvasNGonProps extends FilledShapeProps {
  /** The number of sides. */
  sides?: number;
  /** The distance from the center to each corner, in canvas pixels. */
  radius?: number;
}

/** A regular polygon on a Canvas. */
export function CanvasNGon(props: CanvasNGonProps) {
  const {
    origin = [0, 0],
    sides = 5,
    radius = 10,
    fillColor = 'gray',
    transform = [0, 0, 0],
    transformOrigin = [0, 0],
    drawOrigin = ['center', 'center'],
    zIndex = 0,
  } = props;
  useCanvasDraw(({ ctx }) => {
    const styles = { ...props, fillColor };
    setStyles(ctx, styles);
    const [x, y] = centerOf(origin, drawOrigin, radius, radius);
    ctx.translate(x + num(transform[0]), y + num(transform[1]));
    applyTransform(ctx, transform, transformOrigin);
    if (sides < 3) return;
    const angle = (Math.PI * 2) / sides;
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const px = radius * Math.cos(i * angle);
      const py = radius * Math.sin(i * angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    fillAndStroke(ctx, styles);
  }, zIndex);
  return null;
}

export interface CanvasRectProps extends FilledShapeProps {
  /** The width, in canvas pixels. */
  width?: number;
  /** The height, in canvas pixels. */
  height?: number;
  /** The corners' radius. */
  radii?: number;
}

/** A rectangle on a Canvas. */
export function CanvasRect(props: CanvasRectProps) {
  const {
    origin = [0, 0],
    width = 10,
    height = 10,
    radii = 0,
    fillColor = 'gray',
    transform = [0, 0, 0],
    transformOrigin = [0, 0],
    drawOrigin = ['center', 'center'],
    zIndex = 0,
  } = props;
  useCanvasDraw(({ ctx }) => {
    const styles = { ...props, fillColor };
    setStyles(ctx, styles);
    // centerOf gives the center; the rectangle is drawn from its top left corner.
    const [cx, cy] = centerOf(origin, drawOrigin, width / 2, height / 2);
    ctx.translate(cx - width / 2 + num(transform[0]), cy - height / 2 + num(transform[1]));
    applyTransform(ctx, transform, transformOrigin, [width / 2, height / 2]);
    ctx.roundRect(0, 0, width, height, radii);
    fillAndStroke(ctx, styles);
  }, zIndex);
  return null;
}

export interface CanvasLineProps extends ShapeProps {
  /** The points to join, as [x, y] for each, one after another, in canvas pixels. */
  points?: Uint8Array | readonly number[];
  /** The line's color. */
  color?: string;
  /** The line's width. */
  lineWidth?: number;
}

/** A line through a list of points on a Canvas. */
export function CanvasLine({
  points = [],
  opacity = 1,
  color = 'gray',
  lineWidth = 2,
  transform = [0, 0, 0],
  transformOrigin = [0, 0],
  zIndex = 0,
}: CanvasLineProps) {
  const pairs = useMemo(() => getPoses(points, 2), [points]);
  useCanvasDraw(({ ctx }) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color || 'gray';
    ctx.translate(num(transform[0]), num(transform[1]));
    applyTransform(ctx, transform, transformOrigin);
    if (pairs.length < 2) return;
    for (let i = 0; i < pairs.length - 1; i += 1) {
      ctx.moveTo(pairs[i][0], pairs[i][1]);
      ctx.lineTo(pairs[i + 1][0], pairs[i + 1][1]);
    }
    ctx.stroke();
  }, zIndex);
  return null;
}

export interface CanvasTextProps extends FilledShapeProps {
  /** The text. */
  text?: string;
  /** The font family. */
  fontName?: string;
  /** The font size, in canvas pixels. */
  fontSize?: number;
}

/** Text on a Canvas. */
export function CanvasText(props: CanvasTextProps) {
  const {
    text = '',
    origin = [0, 0],
    fontName = 'sans-serif',
    fontSize = 12,
    fillColor = 'gray',
    strokeWidth = 2,
    transform = [0, 0, 0],
    transformOrigin = [0, 0],
    drawOrigin = ['center', 'center'],
    zIndex = 0,
  } = props;
  useCanvasDraw(({ ctx }) => {
    const styles = { ...props, fillColor, strokeWidth };
    setStyles(ctx, styles);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${fontSize}px ${fontName || 'sans-serif'}`;
    const metrics = ctx.measureText(text);
    const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const [x, y] = centerOf(origin, drawOrigin, metrics.width / 2, height / 2);
    ctx.translate(x + num(transform[0]), y + num(transform[1]));
    applyTransform(ctx, transform, transformOrigin);
    if (fillColor) ctx.fillText(text, 0, 0);
    if (props.strokeColor) {
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(text, 0, 0);
    }
  }, zIndex);
  return null;
}
