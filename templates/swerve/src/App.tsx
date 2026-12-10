import { useState } from 'react';
import type { SwerveDrivebaseProps } from '@frc-web-components/react';
import { PracticeRobot } from './PracticeRobot';
import { YourRobot } from './YourRobot';

// SwerveDrivebase draws a swerve drive. For each module, the filled blue wedge and
// arrow are where the module is pointing and how fast it's going (its measured
// state), and the red outline is where the robot code wants it (its desired state).
// The green arrows in the middle are the whole robot's speed and turn.
//
// Try it:
//   - Drive the practice robot with the keyboard (open PracticeRobot.tsx).
//   - Then switch to "Your robot" to watch your own robot's swerve drive
//     (open YourRobot.tsx to see what your robot code needs to publish).
//   - Change the display options below and see what each one does.

export default function App() {
  // Which robot to show.
  const [robot, setRobot] = useState<'practice' | 'yours'>('practice');

  // Display options. These are SwerveDrivebase props, passed to whichever robot is shown.
  const [showDesiredStates, setShowDesiredStates] = useState(true);
  const [showRobotRotation, setShowRobotRotation] = useState(true);
  const [redAlliance, setRedAlliance] = useState(false);
  const options: SwerveDrivebaseProps = {
    showDesiredStates,
    showRobotRotation,
    // Turns the whole drawing around, so the field looks the way it does from the red
    // alliance's side.
    angleOffset: redAlliance ? 180 : 0,
  };

  return (
    <div>
      <h1>Swerve Drive</h1>

      <p>
        <label>
          <input type="radio" checked={robot === 'practice'} onChange={() => setRobot('practice')} /> Practice robot
        </label>{' '}
        <label>
          <input type="radio" checked={robot === 'yours'} onChange={() => setRobot('yours')} /> Your robot
        </label>
      </p>

      {robot === 'practice' ? <PracticeRobot options={options} /> : <YourRobot options={options} />}

      <h2>Display options</h2>
      <p>
        <label>
          <input type="checkbox" checked={showDesiredStates} onChange={(e) => setShowDesiredStates(e.target.checked)} />{' '}
          Show desired states (red)
        </label>
        <br />
        <label>
          <input type="checkbox" checked={showRobotRotation} onChange={(e) => setShowRobotRotation(e.target.checked)} />{' '}
          Turn the drawing with the robot
        </label>
        <br />
        <label>
          <input type="checkbox" checked={redAlliance} onChange={(e) => setRedAlliance(e.target.checked)} /> View from
          the red alliance
        </label>
      </p>
    </div>
  );
}
