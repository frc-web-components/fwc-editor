import { useState } from 'react';
import { SwerveDrivebase, useSwerveDrive } from '@frc-web-components/react';
import type { SwerveDrivebaseProps } from '@frc-web-components/react';
import { MODULES, PRACTICE_TABLE, usePracticeSwerve } from './usePracticeSwerve';

// A practice swerve robot to drive with the keyboard. Open usePracticeSwerve.ts to see
// how it works out where each module points and how fast it goes.
//
// options are SwerveDrivebase props from the display options in App.tsx.
export function PracticeRobot({ options }: { options: SwerveDrivebaseProps }) {
  const [fieldOriented, setFieldOriented] = useState(true);

  // Runs the practice robot, which publishes its state to mock NetworkTables data.
  usePracticeSwerve(fieldOriented);

  // Reads it as SwerveDrivebase props, the same way YourRobot.tsx reads a real robot's.
  const drive = useSwerveDrive(PRACTICE_TABLE);

  return (
    <div>
      <p>
        Click the page, then drive with <b>W A S D</b> (or the arrow keys) and turn with <b>Q</b> and <b>E</b>.
      </p>
      <p>
        <label>
          <input type="checkbox" checked={fieldOriented} onChange={(e) => setFieldOriented(e.target.checked)} /> Field
          oriented: W drives up the screen, whichever way the robot faces
        </label>
      </p>

      {/* The practice robot's props first, then the display options, so the options win. */}
      <SwerveDrivebase {...drive} moduleLocations={MODULES} {...options} style={{ width: 360 }} />
    </div>
  );
}
