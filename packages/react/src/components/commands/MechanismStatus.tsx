import { useMemo } from 'react';
import type { ProtobufScheduler } from '../../nt4/SchedulerProto.js';
import { cx, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';
import { mechanismUses } from '../../hooks/useScheduler.js';

const css = `
.fwc-mechanism-status {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 8px;
  font-family: sans-serif;
  font-size: 14px;
  color: var(--frc-mechanism-status-text-color, currentColor);
}
.fwc-mechanism-status-card {
  min-width: 0;
  padding: 8px 10px;
  border-radius: 6px;
  border-left: 4px solid var(--frc-mechanism-status-busy-color, #43a047);
  background: var(--frc-mechanism-status-background, rgba(127, 127, 127, 0.1));
}
.fwc-mechanism-status-card.fwc-idle {
  border-left-color: var(--frc-mechanism-status-idle-color, rgba(127, 127, 127, 0.5));
}
.fwc-mechanism-status-card > * {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fwc-mechanism-status-name {
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  opacity: 0.7;
}
.fwc-mechanism-status-command {
  margin-top: 2px;
  font-size: 16px;
}
.fwc-idle .fwc-mechanism-status-command {
  opacity: 0.6;
}
.fwc-mechanism-status-root {
  margin-top: 2px;
  font-size: 12px;
  opacity: 0.7;
}
.fwc-mechanism-status-empty {
  opacity: 0.6;
}
`;

export interface MechanismStatusProps extends StyleProps {
  /** The scheduler, from useScheduler or a topic of type proto:wpi.proto.ProtobufScheduler. */
  scheduler?: ProtobufScheduler;
  /**
   * The mechanisms to show first, in this order, even when no command is using them.
   * Mechanisms the running commands require are shown after them, by name.
   */
  mechanisms?: readonly string[];
}

/**
 * What each mechanism of a commands v3 robot is doing: the command driving it and, when
 * that command runs inside another, such as a step of a sequence, the command at the top.
 * Mechanisms running only their default command are shown as idle.
 */
export function MechanismStatus({ scheduler, mechanisms, className, style }: MechanismStatusProps) {
  useStyles('mechanism-status', css);
  const key = mechanisms?.join('\n');
  const uses = useMemo(() => mechanismUses(scheduler, mechanisms), [scheduler, key]);

  return (
    <div className={cx('fwc-mechanism-status', className)} style={style}>
      {uses.length === 0 && (
        <div className="fwc-mechanism-status-empty">{scheduler ? 'No mechanisms in use' : 'No scheduler yet'}</div>
      )}
      {uses.map(({ mechanism, command, root, idle }) => (
        <div key={mechanism} className={cx('fwc-mechanism-status-card', idle && 'fwc-idle')}>
          <div className="fwc-mechanism-status-name" title={mechanism}>
            {mechanism}
          </div>
          <div className="fwc-mechanism-status-command" title={command?.name}>
            {command ? command.name : 'No command'}
          </div>
          {root && root !== command && (
            <div className="fwc-mechanism-status-root" title={root.name}>
              in {root.name}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
