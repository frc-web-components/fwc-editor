import { Icon } from './Icon.js';
import { cx, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-sendable-chooser {
  display: inline-block;
  min-width: 220px;
  font-family: sans-serif;
}
.fwc-sendable-chooser-container {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fwc-sendable-chooser p {
  color: var(--frc-sendable-chooser-label-color, currentColor);
  margin: 0;
  font-size: 13px;
  padding-left: 3px;
}
.fwc-sendable-chooser-input {
  display: flex;
  align-items: flex-end;
  gap: 7px;
  width: 100%;
}
.fwc-sendable-chooser-input > .fwc-icon {
  width: 20px;
  height: 20px;
  margin-bottom: 12px;
  flex: none;
}
.fwc-sendable-chooser label {
  position: relative;
  display: inline-block;
  width: 100%;
}
.fwc-sendable-chooser label:after {
  content: ' ';
  position: absolute;
  right: 15px;
  top: 46%;
  margin-top: -3px;
  z-index: 2;
  pointer-events: none;
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 6.9px 4px 0 4px;
  border-color: #aaa transparent transparent transparent;
}
.fwc-sendable-chooser select {
  width: 100%;
  -webkit-tap-highlight-color: rgba(0, 0, 0, 0);
  outline: 0 none;
  -webkit-appearance: none;
  -moz-appearance: none;
  appearance: none;
  padding: 0 30px 0 10px;
  border: 1px solid #e0e0e0;
  border-radius: 3px;
  line-height: 36px;
  height: 36px;
  background: #fff;
  color: #000;
  margin: 0 5px 5px 0;
}
`;

export interface SendableChooserProps extends StyleProps {
  /** The choices. */
  options?: readonly string[];
  /** The choice picked in the dropdown. */
  selected?: string;
  /** The robot's default choice. */
  default?: string;
  /** The choice the robot is using. A check shows when it matches `selected`, a cross when it doesn't. */
  active?: string;
  /** Text above the dropdown. */
  label?: string;
  /** Called with the choice picked. */
  onChange?: (selected: string) => void;
}

/** A dropdown for a WPILib SendableChooser, such as the autonomous routine picker. */
export function SendableChooser({
  options = [],
  selected = '',
  active = '',
  label = 'Auto Choices',
  onChange,
  className,
  style,
}: SendableChooserProps) {
  useStyles('sendable-chooser', css);
  const [current, setCurrent] = useSyncedState(selected);

  return (
    <div className={cx('fwc-sendable-chooser', className)} style={style}>
      <div className="fwc-sendable-chooser-container">
        {label && <p>{label}</p>}
        <div className="fwc-sendable-chooser-input">
          <label>
            <select
              value={current}
              aria-label={label || 'Choices'}
              onChange={(ev) => {
                setCurrent(ev.target.value);
                onChange?.(ev.target.value);
              }}
            >
              {options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          {options.length > 0 &&
            (current === active ? <Icon icon="check" color="green" /> : <Icon icon="close" color="red" />)}
        </div>
      </div>
    </div>
  );
}

export default SendableChooser;
