// Hit-test helpers for field objects. Points are { x, y } in any one unit.
import type { FieldPoint } from './Field.js';

/**
 * Whether `point` is inside a rectangle centered on `center`, `length` long along its
 * heading and `width` wide, turned `radians` counter-clockwise, as a robot's frame is.
 */
export function pointInRotatedRect(point: FieldPoint, center: FieldPoint, length: number, width: number, radians: number): boolean {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const along = dx * Math.cos(radians) + dy * Math.sin(radians);
  const across = -dx * Math.sin(radians) + dy * Math.cos(radians);
  return Math.abs(along) <= length / 2 && Math.abs(across) <= width / 2;
}

/** Whether `point` is inside the polygon with these corners, in order. */
export function pointInPolygon(point: FieldPoint, corners: readonly FieldPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const a = corners[i];
    const b = corners[j];
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The shortest distance from `point` to the line through `points`, one after another. */
export function distanceToPolyline(point: FieldPoint, points: readonly FieldPoint[]): number {
  if (points.length === 0) return Infinity;
  if (points.length === 1) return Math.hypot(point.x - points[0].x, point.y - points[0].y);
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSquared = abx * abx + aby * aby;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby) / lengthSquared));
    best = Math.min(best, Math.hypot(point.x - (a.x + t * abx), point.y - (a.y + t * aby)));
  }
  return best;
}
