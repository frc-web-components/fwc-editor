import { CommandTimeline, CommandTree, MechanismStatus, NumberBar, useScheduler } from '@frc-web-components/react';

/** The display options from App.tsx. */
export interface ViewOptions {
  hideDefaultCommands: boolean;
  /** Seconds of history in the timeline. */
  viewTime: number;
  paused: boolean;
}

// The three commands v3 components, all showing the same scheduler. useScheduler() reads it
// from NetworkTables, where the practice robot publishes one just like a real robot's.
export function SchedulerView({
  topic,
  mechanisms,
  options,
}: {
  /** The scheduler's topic. Left out, it's the first one that holds a scheduler. */
  topic?: string;
  /** Mechanisms to always show, in this order. Others show up once a command uses them. */
  mechanisms?: string[];
  options: ViewOptions;
}) {
  const scheduler = useScheduler(topic);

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
