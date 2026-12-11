import { CommandTimeline, CommandTree, MechanismStatus, NumberBar } from '@frc-web-components/react';
import type { ProtobufScheduler } from '@frc-web-components/react';

/** The display options from App.tsx. */
export interface ViewOptions {
  hideDefaultCommands: boolean;
  /** Seconds of history in the timeline. */
  viewTime: number;
  paused: boolean;
}

// The three commands v3 components, all reading the same scheduler. Each takes it as its
// scheduler prop: from the practice robot here, or from useScheduler() for a real one.
export function SchedulerView({
  scheduler,
  mechanisms,
  options,
}: {
  scheduler: ProtobufScheduler | undefined;
  /** Mechanisms to always show, in this order. Others show up once a command uses them. */
  mechanisms?: string[];
  options: ViewOptions;
}) {
  return (
    <div style={{ display: 'grid', gap: 8, maxWidth: 900 }}>
      {/* MechanismStatus: the command driving each mechanism right now. */}
      <h2>Mechanisms</h2>
      <MechanismStatus scheduler={scheduler} mechanisms={mechanisms} />

      {/* CommandTimeline: which command each mechanism ran over the last few seconds. */}
      <h2>Timeline</h2>
      <CommandTimeline
        scheduler={scheduler}
        mechanisms={mechanisms}
        viewTime={options.viewTime}
        hideDefaultCommands={options.hideDefaultCommands}
        paused={options.paused}
      />

      {/* CommandTree: every running command, with the commands it started inside it. */}
      <h2>Running commands</h2>
      <CommandTree scheduler={scheduler} hideDefaultCommands={options.hideDefaultCommands} />

      {/*
        The scheduler also reports how long its last run took. A robot loop has 20 ms for
        everything, so this should stay well under that.
      */}
      <h2>Scheduler time</h2>
      <NumberBar value={scheduler?.lastTimeMs ?? 0} min={0} max={2} unit="ms" style={{ maxWidth: 400 }} />
    </div>
  );
}
