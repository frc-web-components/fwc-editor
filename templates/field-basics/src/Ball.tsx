import { useState } from 'react';
import { useFieldObject } from '@frc-web-components/robot-react';

// A ball you can drag around the field. Click it to change its color.
//
// useFieldObject is like useFieldDraw (see Target.tsx), but the mouse can also
// click and drag what it draws.
export function Ball() {
  // Where the ball is, in meters, and its color.
  const [x, setX] = useState(5);
  const [y, setY] = useState(6);
  const [color, setColor] = useState('yellow');

  // How far it is from the ball's center to its edge, in meters.
  const size = 0.3;

  useFieldObject({
    // Draws the ball, the same way Target.tsx draws the target.
    draw: ({ ctx, xToPx, yToPx, lengthToPx }) => {
      ctx.beginPath();
      ctx.arc(xToPx(x), yToPx(y), lengthToPx(size), 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'black';
      ctx.stroke();
    },

    // Tells the field whether the mouse is on the ball.
    // point is where the mouse is, in meters. It's on the ball when it's
    // closer to the ball's center than the ball's size.
    hitTest: (point) => Math.hypot(point.x - x, point.y - y) <= size,

    // This runs when you click the ball.
    onClick: () => {
      if (color === 'yellow') {
        setColor('purple');
      } else {
        setColor('yellow');
      }
    },

    // This runs while you drag the ball.
    // event.x and event.y are where the mouse is, in meters.
    onDrag: (event) => {
      setX(event.x);
      setY(event.y);
    },
  });

  // Everything is drawn on the field's canvas, so there's nothing else to show here.
  return null;
}
