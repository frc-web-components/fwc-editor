import { useMemo } from 'react';
import type { ProtobufScheduler } from '../../nt4/SchedulerProto.js';
import { cx, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';
import { commandTree, formatPriority } from '../../hooks/useScheduler.js';
import type { CommandNode } from '../../hooks/useScheduler.js';

const css = `
.fwc-command-tree {
  display: block;
  font-family: sans-serif;
  font-size: 14px;
  color: var(--frc-command-tree-text-color, currentColor);
}
.fwc-command-tree ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.fwc-command-tree ul ul {
  margin-left: 9px;
  padding-left: 12px;
  border-left: 1px solid var(--frc-command-tree-line-color, rgba(127, 127, 127, 0.4));
}
.fwc-command-tree-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  padding: 3px 0;
}
.fwc-command-tree-name {
  font-weight: 600;
}
.fwc-command-tree ul ul .fwc-command-tree-name {
  font-weight: normal;
}
.fwc-command-tree-default > .fwc-command-tree-row {
  opacity: 0.55;
}
.fwc-command-tree-chip {
  padding: 0 6px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 18px;
  background: var(--frc-command-tree-chip-color, rgba(127, 127, 127, 0.18));
}
.fwc-command-tree-mechanism {
  background: var(--frc-command-tree-mechanism-color, rgba(33, 150, 243, 0.2));
}
.fwc-command-tree-time {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}
.fwc-command-tree-heading {
  margin: 8px 0 2px;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  opacity: 0.7;
}
.fwc-command-tree-empty {
  opacity: 0.6;
}
`;

export interface CommandTreeProps extends StyleProps {
  /** The scheduler, from useScheduler or a topic of type proto:wpi.proto.ProtobufScheduler. */
  scheduler?: ProtobufScheduler;
  /** Hide mechanisms' default commands, which run whenever nothing else is using the mechanism. */
  hideDefaultCommands?: boolean;
  /** Show each command's priority, when it isn't the default of 0. */
  showPriorities?: boolean;
  /** Show the mechanisms each command requires. */
  showRequirements?: boolean;
  /** Show how long each command took in the scheduler's last run. */
  showTimes?: boolean;
}

function CommandRow({ node, props }: { node: CommandNode; props: Required<Omit<CommandTreeProps, keyof StyleProps | 'scheduler'>> }) {
  const time = node.lastTimeMs;
  const total = node.totalTimeMs;
  return (
    <li className={cx(node.isDefaultCommand && 'fwc-command-tree-default')}>
      <div className="fwc-command-tree-row">
        <span className="fwc-command-tree-name">{node.name}</span>
        {node.isDefaultCommand && <span className="fwc-command-tree-chip">default</span>}
        {props.showPriorities && node.priority !== 0 && (
          <span className="fwc-command-tree-chip">priority {formatPriority(node.priority)}</span>
        )}
        {props.showRequirements &&
          node.requirements.map(({ name }) => (
            <span key={name} className="fwc-command-tree-chip fwc-command-tree-mechanism">
              {name}
            </span>
          ))}
        {props.showTimes && time !== undefined && (
          <span
            className="fwc-command-tree-time"
            title={total === undefined ? undefined : `${total.toFixed(1)} ms in all`}
          >
            {time.toFixed(2)} ms
          </span>
        )}
      </div>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <CommandRow key={child.id} node={child} props={props} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The commands a commands v3 scheduler is running, each with the commands it started
 * inside it, such as the steps of a sequence or the commands it awaits. Shows each
 * command's priority, the mechanisms it requires and how long it took in the last run.
 */
export function CommandTree({
  scheduler,
  hideDefaultCommands = false,
  showPriorities = true,
  showRequirements = true,
  showTimes = true,
  className,
  style,
}: CommandTreeProps) {
  useStyles('command-tree', css);
  const running = useMemo(() => {
    const roots = commandTree(scheduler?.runningCommands);
    return hideDefaultCommands ? roots.filter((root) => !root.isDefaultCommand) : roots;
  }, [scheduler, hideDefaultCommands]);
  const queued = useMemo(() => commandTree(scheduler?.queuedCommands), [scheduler]);
  const options = { hideDefaultCommands, showPriorities, showRequirements, showTimes };

  return (
    <div className={cx('fwc-command-tree', className)} style={style}>
      {!scheduler ? (
        <div className="fwc-command-tree-empty">No scheduler yet</div>
      ) : running.length === 0 ? (
        <div className="fwc-command-tree-empty">No commands running</div>
      ) : (
        <ul>
          {running.map((node) => (
            <CommandRow key={node.id} node={node} props={options} />
          ))}
        </ul>
      )}
      {queued.length > 0 && (
        <>
          <div className="fwc-command-tree-heading">Queued</div>
          <ul>
            {queued.map((node) => (
              <CommandRow key={node.id} node={node} props={options} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
