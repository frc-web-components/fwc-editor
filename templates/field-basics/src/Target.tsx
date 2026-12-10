import { useFieldDraw } from '@frc-web-components/robot-react';

// Draws a red and white target on the field, centered at x and y (in meters).
export function Target({ x, y }: { x: number; y: number }) {
  // The function inside useFieldDraw runs again and again, to draw every frame.
  // ctx is the canvas to draw on.
  // xToPx and yToPx turn a spot on the field (in meters) into a spot on the canvas (in pixels).
  // lengthToPx does the same for a distance.
  useFieldDraw(({ ctx, xToPx, yToPx, lengthToPx }) => {
    // A big red circle, 0.5 meters from its center to its edge.
    ctx.beginPath();
    ctx.arc(xToPx(x), yToPx(y), lengthToPx(0.5), 0, 2 * Math.PI);
    ctx.fillStyle = 'red';
    ctx.fill();

    // A smaller white circle on top of it.
    ctx.beginPath();
    ctx.arc(xToPx(x), yToPx(y), lengthToPx(0.25), 0, 2 * Math.PI);
    ctx.fillStyle = 'white';
    ctx.fill();
  });

  // Everything is drawn on the field's canvas, so there's nothing else to show here.
  return null;
}
