import { useFieldObject, type FieldPoint } from '@frc-web-components/robot-react';

export interface Piece {
  id: number;
  x: number;
  y: number;
}

/** The piece's radius in meters, so it grows and shrinks with the field. */
const RADIUS = 0.3;

interface GamePieceProps {
  piece: Piece;
  selected: boolean;
  inRange: boolean;
  onSelect: () => void;
  onMove: (delta: FieldPoint) => void;
  onRemove: () => void;
}

/**
 * A game piece you can click, drag and right-click.
 *
 * useFieldObject is like useFieldDraw with two extras: a `hitTest`, which tells the
 * Field whether a point is on the object, and event handlers. With those, the Field
 * sends the object its clicks and drags, and lists it in its own events.
 */
export function GamePiece({ piece, selected, inRange, onSelect, onMove, onRemove }: GamePieceProps) {
  const { x, y } = piece;

  useFieldObject({
    // `id` and `data` are what the Field's events report in `event.objects`.
    id: `piece ${piece.id}`,
    data: piece,

    draw: ({ ctx, xToPx, yToPx, lengthToPx, pixelRatio }) => {
      ctx.beginPath();
      ctx.arc(xToPx(x), yToPx(y), lengthToPx(RADIUS), 0, Math.PI * 2);
      ctx.fillStyle = inRange ? '#66bb6a' : '#ffa726';
      ctx.fill();
      ctx.lineWidth = (selected ? 4 : 2) * pixelRatio;
      ctx.strokeStyle = selected ? 'white' : 'black';
      ctx.stroke();
    },

    // `point` is where the pointer is, in meters. It's on the piece if it's within RADIUS.
    hitTest: (point) => Math.hypot(point.x - x, point.y - y) <= RADIUS,

    onClick: onSelect,
    onContextMenu: onRemove, // a right click
    // Having any drag handler makes the object draggable. `delta` is how far the
    // pointer moved since the last drag event, so adding it moves the piece along.
    onDragStart: onSelect,
    onDrag: (event) => onMove(event.delta),
  });

  return null;
}
