import { useFieldObject } from '@frc-web-components/robot-react';
import { plannerColors } from '../theme';
import { usePlan, type Waypoint } from './usePlan';

/** The marker's radius in CSS pixels. It stays this size however large the field is drawn. */
const RADIUS = 11;

interface WaypointMarkerProps {
  waypoint: Waypoint;
  /** Its place in the route, from 0. */
  index: number;
  selected: boolean;
}

/**
 * A waypoint on the field: a numbered circle with a line showing the robot's heading.
 *
 * It's an example of a field object of your own. useFieldObject gives the Field what to
 * draw on each frame and how to tell whether the pointer is on the object. With a hit
 * test, the Field sends the object its clicks and drags, and lists it in its own events.
 */
export function WaypointMarker({ waypoint, index, selected }: WaypointMarkerProps) {
  const { select, updateWaypoint, removeWaypoint } = usePlan.getState();
  const { id, x, y, heading } = waypoint;

  useFieldObject({
    id: `waypoint-${id}`,
    data: waypoint,

    // The field's draw API converts field positions (meters here, the Field's unit) to
    // canvas pixels. Canvas pixels are device pixels, so sizes meant in CSS pixels are
    // multiplied by pixelRatio.
    draw: ({ ctx, xToPx, yToPx, pxToLength, pixelRatio, rotation }) => {
      const r = RADIUS * pixelRatio;
      const cx = xToPx(x);
      const cy = yToPx(y);

      // The heading line, worked out in field coordinates so it points the right way
      // however the field is turned or which alliance it's measured from.
      const reach = pxToLength(r * 2.2);
      const radians = (heading * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(xToPx(x + reach * Math.cos(radians)), yToPx(y + reach * Math.sin(radians)));
      ctx.lineWidth = 3 * pixelRatio;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'white';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = selected ? plannerColors.selected : plannerColors.waypoint;
      ctx.fill();
      ctx.lineWidth = 2 * pixelRatio;
      ctx.strokeStyle = selected ? 'white' : '#000a';
      ctx.stroke();

      // The canvas turns with the field; turning the number back keeps it upright
      // when the field is flipped for the red side.
      ctx.translate(cx, cy);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.fillStyle = '#000';
      ctx.font = `bold ${12 * pixelRatio}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(index + 1), 0, pixelRatio);
    },

    // `point` is where the pointer is, in the field's unit. A little more than the
    // radius makes the marker easier to grab.
    hitTest: (point, field) => Math.hypot(point.x - x, point.y - y) <= field.pxToLength(RADIUS * 1.3 * field.pixelRatio),

    onClick: () => select({ kind: 'waypoint', id }),
    onDoubleClick: () => removeWaypoint(id),
    onContextMenu: () => removeWaypoint(id),
    // Each drag event says how far the pointer moved since the last one.
    onDragStart: () => select({ kind: 'waypoint', id }),
    onDrag: ({ delta }) => updateWaypoint(id, delta, true),
  });

  return null;
}
