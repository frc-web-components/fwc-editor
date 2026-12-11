// Reading a WPILib commands v3 scheduler from NetworkTables, and working out from it
// which commands run inside which and which mechanisms they're using.
//
// The scheduler isn't published by itself. Log it with Epilogue, by keeping it in a
// field of your @Logged Robot class:
//
//   private final Scheduler scheduler = Scheduler.getDefault();
//
// which puts it at /Telemetry/Robot/scheduler, or with Telemetry.log("Scheduler",
// Scheduler.getDefault()) in robotPeriodic, which puts it at /Telemetry/Scheduler.

import useNt4Store from '../../store/useNt4Store.js';
import { SCHEDULER_PROTO_TYPE } from '../../nt4/SchedulerProto.js';
import type { ProtobufCommand, ProtobufScheduler } from '../../nt4/SchedulerProto.js';
import type { TopicState } from '../../store/useNt4Store.js';

/** Command.LOWEST_PRIORITY: any command can interrupt it. Mechanisms' idle commands have it. */
export const LOWEST_PRIORITY = -2147483648;
/** Command.HIGHEST_PRIORITY: only other highest-priority commands can interrupt it. */
export const HIGHEST_PRIORITY = 2147483647;

function isScheduler(value: unknown): value is ProtobufScheduler {
  return typeof value === 'object' && value !== null && Array.isArray((value as ProtobufScheduler).runningCommands);
}

function findSchedulerTopic(topics: Record<string, TopicState>): string | undefined {
  return Object.keys(topics).find((key) => topics[key].type === SCHEDULER_PROTO_TYPE);
}

/**
 * The commands v3 scheduler in `topic`, or, without a topic, in the first topic that
 * holds one, wherever the robot logs it. Undefined until the robot has published it.
 */
export function useScheduler(topic?: string): ProtobufScheduler | undefined {
  return useNt4Store((s) => {
    const key = topic || findSchedulerTopic(s.topics);
    const value = key ? s.topics[key]?.value : undefined;
    return isScheduler(value) ? value : undefined;
  });
}

/** The topic useScheduler() reads when it isn't given one: the first that holds a commands v3 scheduler. */
export function useSchedulerTopic(): string | undefined {
  return useNt4Store((s) => findSchedulerTopic(s.topics));
}

/** A running command, with the commands it started. */
export interface CommandNode extends ProtobufCommand {
  children: CommandNode[];
  /** 0 for a command nothing else started, 1 for its children, and so on. */
  depth: number;
}

/** Arranges commands by which started which: each command's children are the commands it started. */
export function commandTree(commands: readonly ProtobufCommand[] = []): CommandNode[] {
  const nodes = new Map<number, CommandNode>();
  for (const command of commands) nodes.set(command.id, { ...command, children: [], depth: 0 });
  const roots: CommandNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId === undefined ? undefined : nodes.get(node.parentId);
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  const setDepth = (node: CommandNode, depth: number, seen: Set<CommandNode>) => {
    if (seen.has(node)) return;
    seen.add(node);
    node.depth = depth;
    for (const child of node.children) setDepth(child, depth + 1, seen);
  };
  const seen = new Set<CommandNode>();
  for (const root of roots) setDepth(root, 0, seen);
  return roots;
}

/** What one mechanism is doing. */
export interface MechanismUse {
  mechanism: string;
  /** The innermost running command that requires the mechanism: the one actually driving it. */
  command?: ProtobufCommand;
  /** The command that `command` runs inside of, at the top. The same as `command` when nothing started it. */
  root?: ProtobufCommand;
  /** Whether the mechanism is only running its default command. */
  idle: boolean;
}

/**
 * What each mechanism is doing. Lists `mechanisms` first, in their order, even when
 * nothing is using them, and then the other mechanisms running commands require, by name.
 */
export function mechanismUses(scheduler: ProtobufScheduler | undefined, mechanisms: readonly string[] = []): MechanismUse[] {
  const commands = scheduler?.runningCommands ?? [];
  const byId = new Map(commands.map((c) => [c.id, c]));
  const rootOf = (command: ProtobufCommand) => {
    let current = command;
    for (let i = 0; i < commands.length && current.parentId !== undefined; i++) {
      const parent = byId.get(current.parentId);
      if (!parent) break;
      current = parent;
    }
    return current;
  };

  // A parent comes before the commands it starts, and two commands that aren't one
  // inside the other can't require the same mechanism. So the last command to require a
  // mechanism is the innermost one.
  const innermost = new Map<string, ProtobufCommand>();
  for (const command of commands) for (const { name } of command.requirements) innermost.set(name, command);

  const names = [...mechanisms, ...[...innermost.keys()].filter((name) => !mechanisms.includes(name)).sort()];
  return names.map((mechanism) => {
    const command = innermost.get(mechanism);
    const root = command && rootOf(command);
    return { mechanism, command, root, idle: !command || (!!command.isDefaultCommand && root === command) };
  });
}

/** A command's priority as text: "lowest", "highest" or the number. */
export function formatPriority(priority: number): string {
  if (priority <= LOWEST_PRIORITY) return 'lowest';
  if (priority >= HIGHEST_PRIORITY) return 'highest';
  return String(priority);
}
