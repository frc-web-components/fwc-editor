import { MECHANISMS, aimAndShoot, driveToHub, intake, shoot, stow } from './practice/commands';
import type { PracticeCommand } from './practice/PracticeScheduler';
import { usePracticeScheduler } from './practice/usePracticeScheduler';
import { SchedulerView } from './SchedulerView';
import type { ViewOptions } from './SchedulerView';

// The buttons, and what each one tries. Open practice/commands.ts to see the commands.
const BUTTONS: { command: PracticeCommand; about: string }[] = [
  { command: intake, about: 'Runs the intake for 2 s.' },
  { command: driveToHub, about: 'Drives for 3 s.' },
  { command: shoot, about: 'A sequence: spin up, then feed and shoot at the same time.' },
  { command: aimAndShoot, about: 'Aims with the drive, then runs Shoot. Requires nothing itself.' },
  { command: stow, about: 'Priority 10: try Intake while it runs.' },
];

// A pretend robot running commands v3. Press the buttons and watch how the commands
// take mechanisms from each other. Things to try:
//   - Intake, then Shoot while it runs: Shoot needs the intake too, so it interrupts it.
//   - Aim and shoot, then Intake while it aims: the intake is free, so both run.
//     Press Intake again while it shoots: now they conflict, and the whole of
//     Robot.AimAndShoot is canceled, not just the step that used the intake.
//   - Stow, then Intake: Intake's priority is lower, so it doesn't start.
export function PracticeRobot({ options }: { options: ViewOptions }) {
  const { scheduler, message, schedule, cancelAll } = usePracticeScheduler();

  return (
    <div>
      <p style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {BUTTONS.map(({ command, about }) => (
          <button key={command.name} title={about} onClick={() => schedule(command)}>
            {command.name}
          </button>
        ))}
        <button onClick={cancelAll}>Cancel all</button>
      </p>
      <p style={{ minHeight: '1.5em' }}>{message}</p>

      <SchedulerView scheduler={scheduler} mechanisms={MECHANISMS} options={options} />
    </div>
  );
}
