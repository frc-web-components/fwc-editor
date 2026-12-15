// WPILib commands v2: a command, a subsystem and the CommandScheduler, as their
// dashboard data shows them. Commands v3's scheduler is in useScheduler.ts.
//
// WPILib 2026 publishes them with SmartDashboard.putData("Raise Arm", command). In 2027,
// Telemetry.log("Raise Arm", command) puts one under /Telemetry, for looking at only, and
// Tunables.publish("Raise Arm", command) under /Tunables, where it can also be run.

import { useCallback, useMemo } from 'react';
import { tableKey, tune } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { bool, str, strings } from './values.js';

/** A table's name: the last part of its key. */
function lastPart(key: string): string {
  return key.slice(key.lastIndexOf('/') + 1);
}

export interface CommandState {
  /** Whether the robot has published the command. */
  exists: boolean;
  /** The command's name. In WPILib 2026 it's the name it was put on SmartDashboard with. */
  name: string;
  /** Whether the command is running. */
  running: boolean;
  /** Whether the command is part of a group, which means it can't be run by itself. */
  isParented: boolean;
  /** Whether the command also runs while the robot is disabled. */
  runsWhenDisabled: boolean;
  /** Schedules the command, or cancels it. */
  setRunning: (running: boolean) => void;
}

/**
 * A commands v2 command, such as "/SmartDashboard/Raise Arm" or "/Tunables/Raise Arm",
 * and a function that runs and cancels it.
 *
 * ```tsx
 * const raise = useCommand('/SmartDashboard/Raise Arm');
 * <button onClick={() => raise.setRunning(!raise.running)}>{raise.running ? 'Cancel' : raise.name}</button>
 * ```
 */
export function useCommand(key: string): CommandState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);
  const setRunning = useCallback((running: boolean) => tune(`${table}/running`, running, 'boolean'), [table]);

  return useMemo(
    () => ({
      exists: topics.running !== undefined,
      name: str(topics.name) || str(topics['.name']) || lastPart(table),
      running: bool(topics.running),
      isParented: bool(topics.isParented ?? topics['.isParented']),
      runsWhenDisabled: bool(topics.runsWhenDisabled),
      setRunning,
    }),
    [topics, table, setRunning],
  );
}

export interface SubsystemState {
  /** Whether the robot has published the subsystem. */
  exists: boolean;
  name: string;
  /** Whether a command is using the subsystem. */
  hasCommand: boolean;
  /** The name of the command using the subsystem. */
  command?: string;
  /** Whether the subsystem has a default command. */
  hasDefault: boolean;
  /** The name of the default command. */
  default?: string;
}

/**
 * A commands v2 subsystem, such as "/SmartDashboard/Arm" or "/Telemetry/Arm".
 */
export function useSubsystem(key: string): SubsystemState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);
  return useMemo(() => {
    const hasCommand = bool(topics['.hasCommand']);
    const hasDefault = bool(topics['.hasDefault']);
    return {
      exists: topics['.hasCommand'] !== undefined,
      name: str(topics['.name']) || lastPart(table),
      hasCommand,
      command: hasCommand ? str(topics['.command']) : undefined,
      hasDefault,
      default: hasDefault ? str(topics['.default']) : undefined,
    };
  }, [topics, table]);
}

export interface ScheduledCommand {
  id: number;
  name: string;
}

export interface CommandSchedulerState {
  /** Whether the robot has published the scheduler. */
  exists: boolean;
  /** The running commands. */
  commands: readonly ScheduledCommand[];
  /** Cancels a running command by its id. */
  cancel: (id: number) => void;
}

/**
 * The commands v2 CommandScheduler, such as "/SmartDashboard/Scheduler" or
 * "/Tunables/Scheduler": the running commands, and a function that cancels one. For
 * commands v3, use useScheduler.
 */
export function useCommandScheduler(key: string): CommandSchedulerState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);
  const cancel = useCallback(
    (id: number) => {
      // The robot ignores a value that's the same as the last one, and a command keeps its
      // id, so without sending something else first it could only be canceled once.
      tune(`${table}/Cancel`, [], 'int[]');
      tune(`${table}/Cancel`, [id], 'int[]');
    },
    [table],
  );

  return useMemo(() => {
    const names = strings(topics.Names);
    const ids = Array.isArray(topics.Ids) ? (topics.Ids as number[]) : [];
    return {
      exists: topics.Names !== undefined,
      // The two lists are separate topics, so one can be a moment ahead of the other.
      commands: names.slice(0, ids.length).map((name, i) => ({ id: ids[i], name })),
      cancel,
    };
  }, [topics, cancel]);
}
