import { useMemo } from 'react';
import { num } from '../util.js';
import { useFieldObject } from './Field.js';
import type { FieldObjectEvents, FieldTransform } from './Field.js';
import { distanceToPolyline, pointInRotatedRect } from './geometry.js';
import { convertUnit, getPoses } from './units.js';

/** What every built-in field object takes to be found and handled in field events. */
export interface FieldObjectProps<T = unknown> extends FieldObjectEvents {
  /** Names the object in field events. */
  id?: string;
  /** Anything to pass along in field events. */
  data?: T;
  /** The cursor over the object. Defaults to "grab" when it can be dragged and "pointer" when it can be clicked. */
  cursor?: string;
}

const inherit = <T extends string>(own: T | 'inherit' | undefined, field: T): T => (!own || own === 'inherit' ? field : own);

export interface FieldRobotProps extends FieldObjectProps {
  /** The length unit of `pose`, `width` and `length`. "inherit" uses the field's. */
  unit?: string;
  /** The unit of the pose's rotation. "inherit" uses the field's. */
  rotationUnit?: 'deg' | 'rad' | 'inherit';
  /** The frame's outline color. */
  color?: string;
  /** From 0, invisible, to 1, opaque. */
  opacity?: number;
  /** Where the robot is: [x, y, rotation]. */
  pose?: readonly number[];
  /** The robot's width, side to side. */
  width?: number;
  /** The robot's length, front to back. */
  length?: number;
}

/** A robot on a Field: a box with an arrow pointing forward. */
export function FieldRobot({
  unit = 'inherit',
  rotationUnit = 'inherit',
  color = '#0000ff',
  opacity = 1,
  pose = [0, 0, 0],
  width = 0.6,
  length = 0.9,
  ...events
}: FieldRobotProps) {
  /** The pose's numbers, its unit and its heading in radians. */
  const resolve = (field: FieldTransform) => {
    const u = inherit(unit, field.unit);
    const [x = 0, y = 0, rot = 0] = pose.map((n) => num(n));
    const radians = inherit(rotationUnit, field.rotationUnit) === 'rad' ? rot : (rot * Math.PI) / 180;
    return { u, x, y, radians };
  };

  useFieldObject({
    ...events,
    draw: (api) => {
      const { ctx, xToPx, yToPx, lengthToPx, origin } = api;
      const { u, x, y, radians } = resolve(api);
      ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      ctx.fillStyle = '#222';
      ctx.strokeStyle = color;
      ctx.lineWidth = lengthToPx(3, 'in');

      ctx.translate(xToPx(x, u), yToPx(y, u));
      ctx.rotate(-radians + (origin === 'red' ? Math.PI : 0));
      ctx.roundRect(-lengthToPx(length / 2, u), -lengthToPx(width / 2, u), lengthToPx(length, u), lengthToPx(width, u), 1);
      ctx.fill();
      ctx.stroke();

      // The arrow showing which way is forward.
      ctx.beginPath();
      ctx.fillStyle = 'white';
      ctx.strokeStyle = 'white';
      ctx.lineWidth = lengthToPx(2, 'in');
      ctx.moveTo(-lengthToPx(length * 0.3, u), 0);
      ctx.lineTo(lengthToPx(length * 0.3, u), 0);
      ctx.moveTo(lengthToPx(length * 0.1, u), -lengthToPx(width * 0.25, u));
      ctx.lineTo(lengthToPx(length * 0.3, u), 0);
      ctx.lineTo(lengthToPx(length * 0.1, u), lengthToPx(width * 0.25, u));
      ctx.stroke();
    },
    hitTest: (point, field) => {
      const { u, x, y, radians } = resolve(field);
      const to = (n: number) => convertUnit(n, u, field.unit);
      return pointInRotatedRect(point, { x: to(x), y: to(y) }, to(length), to(width), radians);
    },
  });
  return null;
}

export interface FieldPathProps extends FieldObjectProps {
  /** Points along the path: [x, y, rotation] for each, one after another, or a list of [x, y, rotation]. */
  poses?: Uint8Array | readonly number[] | readonly (readonly number[])[];
  /** Points along the path without rotations: [x, y] for each, one after another. */
  translations?: Uint8Array | readonly number[];
  /** The line's color. */
  color?: string;
  /** The length unit of the points. "inherit" uses the field's. */
  unit?: string;
  /** The line's width in pixels. */
  lineWidth?: number;
  /** From 0, invisible, to 1, opaque. */
  opacity?: number;
}

/** How close, in CSS pixels, the pointer has to be to a path to be on it. */
const PATH_HIT_SLOP = 6;

/** A line through a list of points on a Field, such as a trajectory. */
export function FieldPath({
  poses = [],
  translations = [],
  color = '#FFA500',
  unit = 'inherit',
  lineWidth = 4,
  opacity = 0.7,
  ...events
}: FieldPathProps) {
  const posePoints = useMemo(
    () =>
      poses instanceof Uint8Array || typeof poses[0] === 'number'
        ? getPoses(poses as Uint8Array | readonly number[])
        : (poses as readonly (readonly number[])[]),
    [poses],
  );
  const translationPoints = useMemo(() => getPoses(translations, 2), [translations]);

  useFieldObject({
    ...events,
    draw: ({ ctx, unit: fieldUnit, xToPx, yToPx }) => {
      const u = inherit(unit, fieldUnit);
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = color;
      ctx.globalAlpha = opacity;

      for (const points of [posePoints, translationPoints]) {
        if (points.length < 2) continue;
        for (let i = 0; i < points.length - 1; i += 1) {
          const [x1, y1] = points[i];
          const [x2, y2] = points[i + 1];
          ctx.moveTo(xToPx(x1, u), yToPx(y1, u));
          ctx.lineTo(xToPx(x2, u), yToPx(y2, u));
        }
        ctx.stroke();
      }
    },
    hitTest: (point, field) => {
      const u = inherit(unit, field.unit);
      const to = (n: number) => convertUnit(n, u, field.unit);
      const slop = field.pxToLength(Math.max(lineWidth / 2, PATH_HIT_SLOP * field.pixelRatio));
      return [posePoints, translationPoints].some(
        (points) => points.length > 1 && distanceToPolyline(point, points.map(([x, y]) => ({ x: to(x), y: to(y) }))) <= slop,
      );
    },
  });
  return null;
}
