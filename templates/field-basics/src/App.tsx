import { useState } from 'react';
import {
  Field,
  FieldElement,
  FieldPath,
  FieldRobot,
  type FieldPoint,
  type FieldPointerEvent,
} from '@frc-web-components/robot-react';
import { GamePiece, type Piece } from './GamePiece';
import { RangeRing } from './RangeRing';

/** How far the robot can reach, in meters. Pieces inside the ring turn green. */
const RANGE = 3;

/**
 * A tour of the 2D Field. Try it:
 *   - Click empty field to add a game piece. Click a piece to select it.
 *   - Drag the robot and the pieces. Double-click the robot to turn it.
 *   - Right-click a piece to remove it.
 *
 * The Field's unit="m" and rotationUnit="deg" mean every position on it is in meters,
 * measured from the blue alliance wall, and every rotation is in degrees. That's true
 * both for the props you give and for the positions events give back.
 */
export default function App() {
  const [robot, setRobot] = useState({ x: 2, y: 4, heading: 0 });
  const [pieces, setPieces] = useState<Piece[]>([
    { id: 1, x: 4.5, y: 2 },
    { id: 2, x: 6, y: 6 },
    { id: 3, x: 8, y: 4 },
  ]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pointer, setPointer] = useState<FieldPoint | null>(null);
  const [message, setMessage] = useState('Click the field to add a game piece.');
  const [flipped, setFlipped] = useState(false);
  const [showGrid, setShowGrid] = useState(true);

  const selected = pieces.find((p) => p.id === selectedId);
  const inRange = (p: Piece) => Math.hypot(p.x - robot.x, p.y - robot.y) <= RANGE;

  const movePiece = (id: number, delta: FieldPoint) =>
    setPieces((all) => all.map((p) => (p.id === id ? { ...p, x: p.x + delta.x, y: p.y + delta.y } : p)));
  const removePiece = (id: number) => {
    setPieces((all) => all.filter((p) => p.id !== id));
    setSelectedId((current) => (current === id ? null : current));
  };

  // A Field event runs for every click, after the clicked object's own onClick.
  // `event.objects` lists what's under the pointer, topmost first, by the `id` (and
  // `data`) each object was given. It's empty when the click is on bare field.
  const handleFieldClick = (event: FieldPointerEvent) => {
    const where = `(${event.x.toFixed(2)}, ${event.y.toFixed(2)}) m`;
    if (event.objects.length > 0) {
      setMessage(`Clicked ${event.objects.map((o) => o.id).join(', ')} at ${where}`);
      return;
    }
    // inField is false on the image's border around the field.
    if (!event.inField) return;
    const id = Math.max(0, ...pieces.map((p) => p.id)) + 1;
    setPieces([...pieces, { id, x: event.x, y: event.y }]);
    setSelectedId(null);
    setMessage(`Added piece ${id} at ${where}`);
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22 }}>Field Basics</h1>
      <label>
        <input type="checkbox" checked={flipped} onChange={(e) => setFlipped(e.target.checked)} /> Flip field
      </label>{' '}
      <label>
        <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Grid
      </label>

      <Field
        game="Rebuilt"
        unit="m"
        rotationUnit="deg"
        rotation={flipped ? 180 : 0}
        showGrid={showGrid}
        gridSize={1}
        onFieldClick={handleFieldClick}
        onFieldPointerMove={(event) => setPointer(event.inField ? { x: event.x, y: event.y } : null)}
        onFieldPointerLeave={() => setPointer(null)}
        style={{ display: 'flex', width: '100%', height: 'auto', aspectRatio: '2 / 1', marginTop: 8 }}
      >
        {/* Objects are drawn in the order they're written: later ones are on top. */}

        {/* 1. Drawing your own things with useFieldDraw. */}
        <RangeRing x={robot.x} y={robot.y} radius={RANGE} />

        {/* 2. A built-in object. A path is a list of [x, y, heading] poses. */}
        <FieldPath id="path" poses={[robot, ...pieces].map((p) => [p.x, p.y, 0])} color="#ffa726" lineWidth={2} />

        {/* 3. Your own clickable, draggable objects, made with useFieldObject. */}
        {pieces.map((piece) => (
          <GamePiece
            key={piece.id}
            piece={piece}
            selected={piece.id === selectedId}
            inRange={inRange(piece)}
            onSelect={() => setSelectedId(piece.id)}
            onMove={(delta) => movePiece(piece.id, delta)}
            onRemove={() => removePiece(piece.id)}
          />
        ))}

        {/* 4. Built-in objects take the same event props as your own. */}
        <FieldRobot
          id="robot"
          pose={[robot.x, robot.y, robot.heading]}
          color="#1e88e5"
          onDrag={({ delta }) => setRobot((r) => ({ ...r, x: r.x + delta.x, y: r.y + delta.y }))}
          onDoubleClick={() => setRobot((r) => ({ ...r, heading: r.heading + 45 }))}
        />

        {/* 5. FieldElement puts any React content at a spot on the field, and keeps it
            there as the field resizes or flips. This label sits above the robot.
            interactive={false} lets clicks pass through it to the field. */}
        <FieldElement x={robot.x} y={robot.y} anchor="bottom" offset={[0, -24]} interactive={false}>
          <span style={tagStyle}>Robot · {robot.heading % 360}°</span>
        </FieldElement>

        {/* A FieldElement can hold working buttons too. This card opens on the selected piece. */}
        {selected && (
          <FieldElement id="card" x={selected.x} y={selected.y} anchor="top" offset={[0, 20]}>
            <div style={cardStyle}>
              <strong>Piece {selected.id}</strong>
              <div>{inRange(selected) ? 'In range' : 'Out of range'}</div>
              <button onClick={() => removePiece(selected.id)}>Delete</button>{' '}
              <button onClick={() => setSelectedId(null)}>Close</button>
            </div>
          </FieldElement>
        )}
      </Field>

      <p style={{ fontVariantNumeric: 'tabular-nums' }}>
        Pointer: {pointer ? `x ${pointer.x.toFixed(2)} m, y ${pointer.y.toFixed(2)} m` : 'off the field'}
        <br />
        {message}
      </p>
    </div>
  );
}

const tagStyle = {
  padding: '2px 8px',
  borderRadius: 12,
  background: '#1e88e5',
  color: 'white',
  fontSize: 12,
  whiteSpace: 'nowrap',
} as const;

const cardStyle = {
  padding: 8,
  borderRadius: 8,
  background: 'white',
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.4)',
  fontSize: 13,
  lineHeight: 1.6,
} as const;
