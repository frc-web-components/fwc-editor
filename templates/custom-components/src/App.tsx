import { useState } from 'react';
import type { ReactNode } from 'react';
import { Alerts } from './components/Alerts';
import { AutoPicker } from './components/AutoPicker';
import { Battery } from './components/Battery';
import { CameraView } from './components/CameraView';
import { CommandButton } from './components/CommandButton';
import { MatchInfo } from './components/MatchInfo';
import { PidTuner } from './components/PidTuner';
import { PreferencesEditor } from './components/PreferencesEditor';
import { StatusLight } from './components/StatusLight';
import { SubsystemStatus } from './components/SubsystemStatus';
import { PracticeRobot } from './PracticeRobot';
import { TOPICS } from './topics';
import { YourRobot } from './YourRobot';

// Dashboard components made from scratch. Each file in components/ is one component: a
// hook from @frc-web-components/react reads the robot's data, and plain HTML shows it.
// Copy one, change how it looks, and it's yours.
//
//   AutoPicker         useSendableChooser    pick the autonomous routine
//   MatchInfo          useDriverStation      the match, alliance and robot mode
//   Battery            useNTValue            one number, as a bar
//   StatusLight        useNTValue            one boolean, as a light
//   Alerts             useAlerts             errors, warnings and infos
//   PidTuner           usePidController      change a PID controller's gains
//   CommandButton      useCommand            run and cancel a command
//   SubsystemStatus    useSubsystem          the command a subsystem is running
//   PreferencesEditor  usePreferences        change the values saved on the robot
//   CameraView         useCameraStream       a camera's live picture
//
// Try it:
//   - Press Raise Arm, and watch the PID tuner's error, the light and the subsystem.
//   - Set P to 4 and press it again: the arm overshoots. Then set D to 1.
//   - Change "Arm/Raised Angle" in the preferences: that's where Raise Arm goes.
//   - Switch to "Your robot", and match the keys in topics.ts to your robot code.

export default function App() {
  // Which robot the components show.
  const [robot, setRobot] = useState<'practice' | 'yours'>('practice');

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1>Custom Components</h1>

      <p>
        <label>
          <input type="radio" checked={robot === 'practice'} onChange={() => setRobot('practice')} /> Practice robot
        </label>{' '}
        <label>
          <input type="radio" checked={robot === 'yours'} onChange={() => setRobot('yours')} /> Your robot
        </label>
      </p>
      {robot === 'practice' ? <PracticeRobot /> : <YourRobot />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
        <Card title="Match">
          <MatchInfo matchTimeTopic={TOPICS.matchTime} />
        </Card>
        <Card title="Autonomous">
          <AutoPicker topic={TOPICS.autoChooser} />
        </Card>
        <Card title="Camera">
          <CameraView name={TOPICS.camera} />
        </Card>
        <Card title="Arm">
          <CommandButton topic={TOPICS.raiseArm} />
          <SubsystemStatus topic={TOPICS.arm} />
          <StatusLight topic={TOPICS.armRaised} label="Raised" />
        </Card>
        <Card title="Arm PID">
          <PidTuner topic={TOPICS.armPid} />
        </Card>
        <Card title="Preferences">
          <PreferencesEditor />
        </Card>
        <Card title="Battery">
          <Battery topic={TOPICS.batteryVoltage} />
        </Card>
        <Card title="Alerts">
          <Alerts topic={TOPICS.alerts} />
        </Card>
      </div>
    </div>
  );
}

/** A box with a title. */
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ background: 'white', border: '1px solid #d5d9de', borderRadius: 8, padding: 12 }}>
      <h2 style={{ margin: '0 0 8px', fontSize: 14, color: '#5f6b7a' }}>{title}</h2>
      {children}
    </section>
  );
}
