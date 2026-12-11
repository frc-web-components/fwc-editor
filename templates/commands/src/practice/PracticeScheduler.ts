import type { ProtobufCommand, ProtobufScheduler } from '@frc-web-components/react';

// A pretend commands v3 scheduler, small enough to read. It follows the same rules as
// WPILib's Scheduler, and reports what it's running the same way, as a
// ProtobufScheduler, so the components can't tell it from a real robot.
//
// The rules:
//   1. A command requires mechanisms. Two commands that require the same mechanism
//      can't run at once: they conflict.
//   2. Starting a command that conflicts with a running one cancels the running one,
//      along with the commands it runs inside of, unless the running one has a higher
//      priority. Then the new command isn't started at all.
//   3. A group (a sequence or parallel commands) requires everything its commands require,
//      so nothing else can take those mechanisms between its steps.
//   4. Whenever no command is using a mechanism, its default command runs.

/** A command for the practice robot. */
export interface PracticeCommand {
  name: string;
  /** Higher priorities can't be interrupted by lower ones. 0 if left out. */
  priority?: number;
  /** The mechanisms the command uses itself. */
  requires?: string[];
  /** How long the command runs, in seconds, when it doesn't run other commands. Infinity runs until interrupted. */
  seconds?: number;
  /** Commands to run one after another. */
  sequence?: PracticeCommand[];
  /** Commands to run at the same time. The group is done when all of them are. */
  parallel?: PracticeCommand[];
  /**
   * Don't require what the commands inside require, like a command made with
   * Command.noRequirements that awaits other commands. Then each command inside takes
   * its mechanisms only while it runs.
   */
  noRequirements?: boolean;
}

/** Everything a command requires: its own mechanisms and, for a group, those of the commands inside. */
export function requirementsOf(command: PracticeCommand): string[] {
  const all = new Set(command.requires ?? []);
  if (!command.noRequirements) {
    for (const child of [...(command.sequence ?? []), ...(command.parallel ?? [])]) {
      for (const mechanism of requirementsOf(child)) all.add(mechanism);
    }
  }
  return [...all];
}

/** A command while it runs. */
interface Running {
  id: number;
  parentId?: number;
  command: PracticeCommand;
  requirements: string[];
  isDefault: boolean;
  /** When it started, in seconds. */
  startedAt: number;
  /** For a sequence, which step is running. */
  step: number;
  lastTimeMs: number;
  totalTimeMs: number;
}

export class PracticeScheduler {
  private running: Running[] = [];
  private nextId = 1;
  private lastTimeMs = 0;

  /** `defaults` is each mechanism's default command, by mechanism. */
  constructor(private readonly defaults: Record<string, PracticeCommand>) {}

  /**
   * Starts a command, like Scheduler.schedule. Returns what happened, as a sentence:
   * which commands it interrupted, or why it didn't start.
   */
  schedule(command: PracticeCommand, now: number): string {
    const requirements = requirementsOf(command);
    const priority = command.priority ?? 0;
    const conflicts = this.running.filter((r) => r.requirements.some((m) => requirements.includes(m)));

    // Rule 2: a running command with a higher priority keeps its mechanisms.
    for (const other of conflicts) {
      if (this.effectivePriority(other) > priority) {
        const shared = other.requirements.filter((m) => requirements.includes(m)).join(', ');
        return `${command.name} didn't start: ${other.command.name} is using ${shared} at a higher priority.`;
      }
    }

    // Otherwise start it, which cancels the commands it conflicts with.
    const interrupted = this.start(command, now, undefined, false)
      .filter((r) => !r.isDefault)
      .map((r) => r.command.name);
    return interrupted.length ? `${command.name} started and interrupted ${interrupted.join(' and ')}.` : `${command.name} started.`;
  }

  /** Cancels every command. The default commands come back on the next run. */
  cancelAll() {
    this.running = [];
  }

  /** One loop of the robot program, like Scheduler.run: finishes commands that are done and starts default commands. */
  run(now: number) {
    for (const r of [...this.running]) {
      const { seconds } = r.command;
      if (seconds !== undefined && now - r.startedAt >= seconds && this.running.includes(r)) this.finish(r, now);
    }

    // Rule 4.
    for (const [mechanism, command] of Object.entries(this.defaults)) {
      if (!this.running.some((r) => r.requirements.includes(mechanism))) this.start(command, now, undefined, true);
    }

    // Pretend timings: a few microseconds for each command, as a real robot would report.
    this.lastTimeMs = 0;
    for (const r of this.running) {
      r.lastTimeMs = 0.005 + Math.random() * (r.command.seconds === undefined ? 0.01 : 0.04);
      r.totalTimeMs += r.lastTimeMs;
      this.lastTimeMs += r.lastTimeMs;
    }
    this.lastTimeMs += 0.02 + Math.random() * 0.03;
  }

  /** What's running, the way a commands v3 scheduler reports it over NetworkTables. */
  snapshot(): ProtobufScheduler {
    const runningCommands: ProtobufCommand[] = this.running.map((r) => ({
      id: r.id,
      parentId: r.parentId,
      name: r.command.name,
      priority: r.command.priority ?? 0,
      requirements: r.requirements.map((name) => ({ name })),
      lastTimeMs: r.lastTimeMs,
      totalTimeMs: r.totalTimeMs,
      isDefaultCommand: r.isDefault || undefined,
    }));
    return { queuedCommands: [], runningCommands, lastTimeMs: this.lastTimeMs };
  }

  /**
   * Starts a command, and the first commands inside it, after canceling the commands it
   * conflicts with (rule 2). Returns the commands it canceled.
   */
  private start(command: PracticeCommand, now: number, parentId: number | undefined, isDefault: boolean): Running[] {
    const requirements = requirementsOf(command);

    // The commands it runs inside of can't conflict with it: they're making room for it.
    const ancestors = new Set<number>();
    for (let id = parentId; id !== undefined; id = this.running.find((x) => x.id === id)?.parentId) ancestors.add(id);
    const conflicts = this.running.filter((r) => !ancestors.has(r.id) && r.requirements.some((m) => requirements.includes(m)));

    // Cancel each conflicting command from the top: the outermost command it runs inside
    // of, stopping below any command the new one also runs inside of.
    const canceled = new Set<Running>();
    for (const other of conflicts) {
      let top = other;
      for (let parent = this.parentOf(top); parent && top.parentId !== parentId; parent = this.parentOf(top)) top = parent;
      canceled.add(top);
    }
    for (const r of canceled) this.cancel(r);

    const r: Running = {
      id: this.nextId++,
      parentId,
      command,
      requirements,
      isDefault,
      startedAt: now,
      step: 0,
      lastTimeMs: 0,
      totalTimeMs: 0,
    };
    // A command is listed before the commands it starts, as in WPILib.
    this.running.push(r);
    if (command.sequence?.length) this.start(command.sequence[0], now, r.id, false);
    for (const child of command.parallel ?? []) this.start(child, now, r.id, false);
    return [...canceled];
  }

  /** A command finished: start the next step of the sequence it's in, or finish the group. */
  private finish(r: Running, now: number) {
    this.running = this.running.filter((x) => x !== r);
    const parent = this.running.find((x) => x.id === r.parentId);
    if (!parent) return;
    const { sequence, parallel } = parent.command;
    if (sequence) {
      parent.step++;
      if (parent.step < sequence.length) this.start(sequence[parent.step], now, parent.id, false);
      else this.finish(parent, now);
    } else if (parallel && !this.running.some((x) => x.parentId === parent.id)) {
      this.finish(parent, now);
    }
  }

  /** Cancels a command and every command inside it. */
  private cancel(r: Running) {
    this.running = this.running.filter((x) => x !== r);
    for (const child of this.running.filter((x) => x.parentId === r.id)) this.cancel(child);
  }

  private parentOf(r: Running) {
    return this.running.find((x) => x.id === r.parentId);
  }

  /** A command's priority, or a higher one of a command it runs inside of. */
  private effectivePriority(r: Running): number {
    let priority = r.command.priority ?? 0;
    for (let parent = this.parentOf(r); parent; parent = this.parentOf(parent)) {
      priority = Math.max(priority, parent.command.priority ?? 0);
    }
    return priority;
  }
}
