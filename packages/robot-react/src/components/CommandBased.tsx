import { ToggleButton } from './ToggleButton.js';
import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-robot-command {
  display: inline-block;
  width: 100px;
  height: 50px;
  font-family: sans-serif;
  font-size: 16px;
  letter-spacing: 0.5px;
}
.fwc-robot-command > .fwc-toggle-button {
  width: 100%;
  height: 100%;
}
.fwc-robot-subsystem {
  display: inline-block;
  font-family: sans-serif;
  font-size: 16px;
  padding: 5px;
  color: var(--frc-label-text-color, currentColor);
}
.fwc-robot-subsystem-body {
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
}
.fwc-robot-subsystem p {
  margin: 0;
  margin-right: 10px;
  margin-top: 5px;
}
.fwc-robot-subsystem header {
  font-weight: bold;
  margin-bottom: 2px;
  color: var(--frc-robot-subsystem-header-color, purple);
}
.fwc-robot-subsystem .fwc-has-value {
  color: green;
}
.fwc-robot-subsystem .fwc-no-value {
  color: red;
}
`;

export interface RobotCommandProps extends StyleProps {
  /** The command's name, shown when there's no label. */
  name?: string;
  /** Whether the command is running. */
  running?: boolean;
  /** Let the button start and stop the command. */
  controllable?: boolean;
  /** The button's text. */
  label?: string;
  /** Called with whether the command should run when the button is clicked. */
  onToggle?: (running: boolean) => void;
}

/** A button that shows whether a command is running and, if it's controllable, starts and stops it. */
export function RobotCommand({ name = 'Command', running = false, controllable = false, label = '', onToggle, className, style }: RobotCommandProps) {
  useStyles('command-based', css);
  return (
    <div className={cx('fwc-robot-command', className)} style={style}>
      <ToggleButton disabled={!controllable} toggled={running} label={label || name} onToggle={onToggle} />
    </div>
  );
}

export interface RobotSubsystemProps extends StyleProps {
  /** The default command's name. */
  default?: string;
  /** The running command's name. */
  command?: string;
  /** Whether a command is running. */
  hasCommand?: boolean;
  /** Whether the subsystem has a default command. */
  hasDefault?: boolean;
  /** The header text, in place of the name. */
  label?: string;
  /** The subsystem's name. */
  name?: string;
  /** Hide the header. */
  hideName?: boolean;
}

/** A subsystem's default and current commands. */
export function RobotSubsystem({
  default: defaultCommand = '',
  command = '',
  hasCommand = false,
  hasDefault = false,
  label = '',
  name = '',
  hideName = false,
  className,
  style,
}: RobotSubsystemProps) {
  useStyles('command-based', css);
  const value = (text: string, has: boolean) =>
    has ? <span className="fwc-has-value">{text}</span> : <span className="fwc-no-value">None</span>;

  return (
    <div className={cx('fwc-robot-subsystem', className)} style={style}>
      {!hideName && <header>{label || name}</header>}
      <div className="fwc-robot-subsystem-body">
        <p>Default command: {value(defaultCommand, hasDefault)}</p>
        <p>Current command: {value(command, hasCommand)}</p>
      </div>
    </div>
  );
}
