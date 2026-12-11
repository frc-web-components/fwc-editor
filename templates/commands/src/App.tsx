import { useState } from 'react';
import { PracticeRobot } from './PracticeRobot';
import { YourRobot } from './YourRobot';
import type { ViewOptions } from './SchedulerView';

// Components for robots that use WPILib's commands v3 framework. They read the
// scheduler: what it's running, which command started which, and which mechanisms each
// command requires.
//
//   MechanismStatus  the command driving each mechanism right now
//   CommandTimeline  which command each mechanism ran over the last few seconds
//   CommandTree      every running command, with the commands it started inside it
//
// Try it:
//   - Run commands on the practice robot (open PracticeRobot.tsx for things to try,
//     and practice/commands.ts for the commands).
//   - Then switch to "Your robot" to watch your own robot's scheduler
//     (open YourRobot.tsx to see what your robot code needs to publish).
//   - Change the display options and see what each one does.

export default function App() {
  // Which robot to show.
  const [robot, setRobot] = useState<'practice' | 'yours'>('practice');

  // Display options, passed to the components (see SchedulerView.tsx).
  const [hideDefaultCommands, setHideDefaultCommands] = useState(false);
  const [viewTime, setViewTime] = useState(10);
  const [paused, setPaused] = useState(false);
  const options: ViewOptions = { hideDefaultCommands, viewTime, paused };

  return (
    <div>
      <h1>Commands</h1>

      <p>
        <label>
          <input type="radio" checked={robot === 'practice'} onChange={() => setRobot('practice')} /> Practice robot
        </label>{' '}
        <label>
          <input type="radio" checked={robot === 'yours'} onChange={() => setRobot('yours')} /> Your robot
        </label>
      </p>

      <p style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <label>
          <input type="checkbox" checked={hideDefaultCommands} onChange={(e) => setHideDefaultCommands(e.target.checked)} />{' '}
          Hide default commands
        </label>{' '}
        <label>
          <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} /> Pause the timeline
        </label>{' '}
        <label>
          Timeline length{' '}
          <select value={viewTime} onChange={(e) => setViewTime(Number(e.target.value))}>
            <option value={5}>5 s</option>
            <option value={10}>10 s</option>
            <option value={30}>30 s</option>
          </select>
        </label>
      </p>

      {robot === 'practice' ? <PracticeRobot options={options} /> : <YourRobot options={options} />}
    </div>
  );
}
