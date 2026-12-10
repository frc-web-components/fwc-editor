import { useEffect, useRef } from 'react';
import { useFieldDraw } from '@frc-web-components/robot-react';
import { plannerColors } from '../theme';

/** How long a point stays on the trail, in milliseconds. */
const TRAIL_MS = 8000;

/**
 * A fading line behind the robot, showing where it has driven lately. It's an example
 * of drawing your own things on the field with useFieldDraw. The draw function runs on
 * every frame, so the trail fades even while the robot stands still.
 */
export function RobotTrail({ pose }: { pose?: readonly number[] }) {
  const points = useRef<{ x: number; y: number; time: number }[]>([]);
  const [x, y] = pose ?? [];

  useEffect(() => {
    if (x === undefined || y === undefined) return;
    const last = points.current[points.current.length - 1];
    // Skip points too close to the last one, so a robot standing still adds nothing.
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.02) points.current.push({ x, y, time: performance.now() });
  }, [x, y]);

  useFieldDraw(({ ctx, xToPx, yToPx, pixelRatio }) => {
    const now = performance.now();
    points.current = points.current.filter((p) => now - p.time < TRAIL_MS);
    ctx.lineWidth = 3 * pixelRatio;
    ctx.lineCap = 'round';
    ctx.strokeStyle = plannerColors.trail;
    for (let i = 1; i < points.current.length; i += 1) {
      const a = points.current[i - 1];
      const b = points.current[i];
      ctx.globalAlpha = 1 - (now - b.time) / TRAIL_MS;
      ctx.beginPath();
      ctx.moveTo(xToPx(a.x), yToPx(a.y));
      ctx.lineTo(xToPx(b.x), yToPx(b.y));
      ctx.stroke();
    }
  });

  return null;
}
