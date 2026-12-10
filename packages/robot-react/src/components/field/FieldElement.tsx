import { useRef } from 'react';
import type { ReactNode } from 'react';
import { cx, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';
import { useFieldEntry } from './Field.js';
import type { FieldObjectProps } from './FieldObjects.js';

const css = `
.fwc-field-element {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  pointer-events: auto;
}
`;

/** Which point of the element sits on its x and y: its center, or the middle of one of its sides. */
export type FieldElementAnchor = 'center' | 'top' | 'bottom' | 'left' | 'right';

const ANCHORS: Record<FieldElementAnchor, string> = {
  center: 'translate(-50%, -50%)',
  top: 'translate(-50%, 0)',
  bottom: 'translate(-50%, -100%)',
  left: 'translate(0, -50%)',
  right: 'translate(-100%, -50%)',
};

export interface FieldElementProps extends FieldObjectProps, StyleProps {
  /** Where the element is on the field. */
  x: number;
  y: number;
  /** The length unit of `x` and `y`. "inherit" uses the field's. */
  unit?: string;
  /**
   * Turns the element with the field, counter-clockwise like a robot's heading; at 0
   * it's square to the field image. Leave it out to keep the element upright on the
   * page however the field is turned.
   */
  rotation?: number;
  /** The unit of `rotation`. "inherit" uses the field's. */
  rotationUnit?: 'deg' | 'rad' | 'inherit';
  /** Which point of the element sits on x and y. Defaults to its center. */
  anchor?: FieldElementAnchor;
  /**
   * Moves the element this many CSS pixels right and down from where `anchor` puts it,
   * such as [0, -16] to keep a label clear of the marker it belongs to.
   */
  offset?: readonly [number, number];
  /**
   * Whether the element gets the pointer. Turn it off for labels that shouldn't block
   * clicks on what's under them; they're then also left out of field events.
   */
  interactive?: boolean;
  /** Any React content: text, a chip, a button, an SVG. It keeps its own size as the field is resized. */
  children?: ReactNode;
}

/**
 * Puts any React content on a Field, at a point on the field. It moves with the field
 * as the field is resized or turned, and gets the pointer like any other element.
 * Field events list it in `objects` when the pointer is over it.
 */
export function FieldElement({
  x,
  y,
  unit = 'inherit',
  rotation,
  rotationUnit = 'inherit',
  anchor = 'center',
  offset,
  interactive = true,
  children,
  className,
  style,
  ...events
}: FieldElementProps) {
  useStyles('field-element', css);
  const ref = useRef<HTMLDivElement>(null);

  useFieldEntry({
    ...events,
    html: true,
    // Called on every frame with the rest of the field's objects, so the element follows the field.
    draw: (field) => {
      const el = ref.current;
      if (!el) return;
      const u = !unit || unit === 'inherit' ? field.unit : unit;
      const ru = !rotationUnit || rotationUnit === 'inherit' ? field.rotationUnit : rotationUnit;
      // The field's container is turned by -rotation; turning the element back by
      // +rotation keeps it upright on the page.
      const degrees =
        rotation === undefined
          ? field.rotation
          : -(ru === 'rad' ? (rotation * 180) / Math.PI : rotation) + (field.origin === 'red' ? 180 : 0);
      el.style.left = `${field.xToPx(x, u) / field.pixelRatio}px`;
      el.style.top = `${field.yToPx(y, u) / field.pixelRatio}px`;
      const [dx = 0, dy = 0] = offset ?? [];
      el.style.transform = `rotate(${degrees}deg) translate(${dx}px, ${dy}px) ${ANCHORS[anchor] ?? ANCHORS.center}`;
      el.style.visibility = '';
    },
    hitTest: interactive
      ? (_point, _field, event) => {
          const box = ref.current?.getBoundingClientRect();
          return !!box && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        }
      : undefined,
  });

  // Hidden until the field has placed it.
  return (
    <div
      ref={ref}
      className={cx('fwc-field-element', className)}
      style={{ visibility: 'hidden', pointerEvents: interactive ? undefined : 'none', ...style }}
    >
      {children}
    </div>
  );
}
