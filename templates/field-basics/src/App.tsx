import { useState } from 'react';
import { Field, FieldElement, FieldRobot } from '@frc-web-components/robot-react';
import { Ball } from './Ball';
import { Target } from './Target';

// Try it:
//   - Click the field to move the target.
//   - Drag the robot around.
//   - Drag the ball, or click it to change its color.
//
// Positions on this field are in meters, measured from the blue alliance wall.

export default function App() {
  // Where the robot is.
  const [robotX, setRobotX] = useState(2);
  const [robotY, setRobotY] = useState(4);

  // Where the target is.
  const [targetX, setTargetX] = useState(8);
  const [targetY, setTargetY] = useState(4);

  // How far the robot is from the target, in meters.
  const distance = Math.hypot(targetX - robotX, targetY - robotY);

  return (
    <div>
      <h1>Field Basics</h1>

      <Field
        game="Rebuilt"
        unit="m"
        style={{ width: 800, height: 400 }}
        // This runs when you click the field.
        // event.x and event.y are where you clicked, in meters.
        onFieldClick={(event) => {
          // event.objects lists what you clicked on, like the robot or the ball.
          // If you clicked on something, leave the target where it is.
          if (event.objects.length > 0) {
            return;
          }
          setTargetX(event.x);
          setTargetY(event.y);
        }}
      >
        {/* A drawing of our own. Open Target.tsx to see how it's drawn. */}
        <Target x={targetX} y={targetY} />

        {/* Something you can click and drag. Open Ball.tsx to see how. */}
        <Ball />

        <FieldRobot
          pose={[robotX, robotY, 0]}
          // This runs while you drag the robot.
          // event.x and event.y are where the mouse is, in meters.
          onDrag={(event) => {
            setRobotX(event.x);
            setRobotY(event.y);
          }}
        />

        {/* FieldElement puts normal page content on the field, at x and y. */}
        <FieldElement x={targetX} y={targetY} anchor="bottom" offset={[0, -30]}>
          <b style={{ background: 'white', padding: 4 }}>{distance.toFixed(1)} m away</b>
        </FieldElement>
      </Field>
    </div>
  );
}
