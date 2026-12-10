import { useState } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import {
  distanceToPolyline,
  Field,
  FieldElement,
  FieldPath,
  FieldRobot,
  useNTValue,
  type FieldPoint,
  type FieldPointerEvent,
} from '@frc-web-components/robot-react';
import { plannerColors } from '../theme';
import { RobotTrail } from './RobotTrail';
import { SelectionPopover } from './SelectionPopover';
import { ROBOT_SIZE, TOPICS } from './topics';
import { formatLength, formatPose, usePlan } from './usePlan';
import { WaypointMarker } from './WaypointMarker';

/** Positions to the centimeter, so the numbers stay readable. */
const round = (meters: number) => Math.round(meters * 100) / 100;

/**
 * The field with the route on it. The Field's unit is meters and its rotation unit
 * degrees, as WPILib's Field2d publishes poses, so every position here, in props and
 * in events, is in meters from the blue alliance wall.
 */
export function FieldView() {
  const game = usePlan((s) => s.game);
  const view = usePlan((s) => s.view);
  const start = usePlan((s) => s.start);
  const waypoints = usePlan((s) => s.waypoints);
  const selected = usePlan((s) => s.selected);
  const { addWaypoint, select, updateStart } = usePlan.getState();

  // The robot's pose as the robot code reports it: [x, y, heading degrees].
  const [robotPose] = useNTValue<number[]>(TOPICS.robotPose);
  const robot = robotPose && robotPose.length >= 3 ? { x: robotPose[0], y: robotPose[1], heading: robotPose[2] } : undefined;

  const [pointer, setPointer] = useState<FieldPoint | null>(null);
  const [hoveringRobot, setHoveringRobot] = useState(false);

  const route = [start, ...waypoints];

  // Field events list the objects under the pointer in `objects`. Clicks on objects
  // (markers, robots, the path, the popover) are handled by those objects, so only a
  // click on bare field adds a waypoint.
  const onFieldClick = (event: FieldPointerEvent) => {
    if (event.objects.length > 0 || !event.inField) return;
    addWaypoint(round(event.x), round(event.y));
    select(null);
  };

  // A click on the path adds a waypoint to the leg that was clicked.
  const insertOnPath = (event: FieldPointerEvent) => {
    let leg = 0;
    let closest = Infinity;
    for (let i = 0; i < route.length - 1; i += 1) {
      const distance = distanceToPolyline(event, [route[i], route[i + 1]]);
      if (distance < closest) [leg, closest] = [i, distance];
    }
    addWaypoint(round(event.x), round(event.y), leg);
  };

  return (
    <Box>
      <Field
        game={game}
        unit="m"
        rotationUnit="deg"
        rotation={view.flipped ? 180 : 0}
        showGrid={view.showGrid}
        gridSize={1}
        onFieldClick={onFieldClick}
        onFieldPointerMove={(event) => setPointer(event.inField ? { x: event.x, y: event.y } : null)}
        onFieldPointerLeave={() => setPointer(null)}
        style={{ display: 'flex', width: '100%', height: 'auto', aspectRatio: '2 / 1' }}
      >
        {/* Objects are drawn in this order, so later ones are on top and get the pointer first. */}
        {robot && <RobotTrail pose={robotPose} />}

        <FieldPath
          id="path"
          poses={route.map((p) => [p.x, p.y, p.heading])}
          color={plannerColors.path}
          lineWidth={3}
          opacity={0.9}
          cursor="copy"
          onClick={insertOnPath}
        />

        {robot && (
          <FieldRobot
            id="robot"
            pose={[robot.x, robot.y, robot.heading]}
            color={plannerColors.robot}
            length={ROBOT_SIZE.length}
            width={ROBOT_SIZE.width}
            onPointerEnter={() => setHoveringRobot(true)}
            onPointerLeave={() => setHoveringRobot(false)}
          />
        )}

        <FieldRobot
          id="start"
          pose={[start.x, start.y, start.heading]}
          color={selected?.kind === 'start' ? plannerColors.selected : plannerColors.start}
          opacity={0.85}
          length={ROBOT_SIZE.length}
          width={ROBOT_SIZE.width}
          onClick={() => select({ kind: 'start' })}
          onDragStart={() => select({ kind: 'start' })}
          onDrag={({ delta }) => updateStart(delta, true)}
        />

        {waypoints.map((waypoint, i) => (
          <WaypointMarker
            key={waypoint.id}
            waypoint={waypoint}
            index={i}
            selected={selected?.kind === 'waypoint' && selected.id === waypoint.id}
          />
        ))}

        {/* A label that doesn't take the pointer, so it never covers what's under it. */}
        {robot && hoveringRobot && (
          <FieldElement x={robot.x} y={robot.y} anchor="bottom" offset={[0, -28]} interactive={false}>
            <Chip size="small" label={`Robot ${formatPose(robot, view.units)}`} sx={{ boxShadow: 4 }} />
          </FieldElement>
        )}

        <SelectionPopover />
      </Field>

      <Typography variant="body2" color="textSecondary" sx={{ mt: 1, minHeight: '1.5em', fontVariantNumeric: 'tabular-nums' }}>
        {pointer
          ? `x ${formatLength(pointer.x, view.units)}, y ${formatLength(pointer.y, view.units)}`
          : 'Click the field to add a waypoint, or the path to add one between two others.'}
      </Typography>
    </Box>
  );
}
