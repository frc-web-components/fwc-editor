import { useFieldDraw } from '@frc-web-components/robot-react';

/**
 * A dashed circle around a point on the field.
 *
 * useFieldDraw is the simplest way to draw on the field. Your function runs on every
 * frame with a canvas (`ctx`) and helpers that turn field positions into canvas pixels.
 * Things drawn this way can't be clicked: the pointer passes through them. To make
 * something clickable or draggable, use useFieldObject instead (see GamePiece.tsx).
 */
export function RangeRing({ x, y, radius }: { x: number; y: number; radius: number }) {
  useFieldDraw(({ ctx, xToPx, yToPx, lengthToPx, pixelRatio }) => {
    ctx.beginPath();
    // xToPx and yToPx turn a position in meters (the Field's unit) into canvas pixels,
    // and lengthToPx does the same for a distance.
    ctx.arc(xToPx(x), yToPx(y), lengthToPx(radius), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(79, 195, 247, 0.15)';
    ctx.fill();

    // Sizes meant in screen pixels, like a line width, are multiplied by pixelRatio so
    // they look the same on every screen.
    ctx.setLineDash([8 * pixelRatio, 6 * pixelRatio]);
    ctx.lineWidth = 2 * pixelRatio;
    ctx.strokeStyle = '#4fc3f7';
    ctx.stroke();
  });

  // It draws on the field's canvas, so there's nothing for React to render.
  return null;
}
