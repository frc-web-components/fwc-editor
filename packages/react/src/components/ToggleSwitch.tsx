import { cx, useElementSize, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-toggle-switch {
  display: inline-block;
  width: 60px;
  height: 34px;
}
.fwc-toggle-switch-label {
  position: relative;
  display: inline-block;
  width: 100%;
  height: 100%;
  margin-bottom: 0;
}
.fwc-toggle-switch-label input {
  opacity: 0;
  width: 0;
  height: 0;
}
.fwc-toggle-switch-track {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: var(--frc-toggle-switch-color, #ccc);
  transition: background-color 0.4s;
}
.fwc-toggle-switch-knob {
  position: absolute;
  display: inline-block;
  background-color: white;
  transition: transform 0.4s;
  border-radius: 50%;
}
.fwc-toggle-switch-label input:checked + .fwc-toggle-switch-track {
  background-color: #2196f3;
}
.fwc-toggle-switch-label input:focus + .fwc-toggle-switch-track {
  box-shadow: 0 0 1px #2196f3;
}
`;

export interface ToggleSwitchProps extends StyleProps {
  /** Whether the switch is on. */
  toggled?: boolean;
  /** Called with the new state when the switch is clicked. */
  onToggle?: (toggled: boolean) => void;
}

/** An on/off switch. */
export function ToggleSwitch({ toggled = false, onToggle, className, style }: ToggleSwitchProps) {
  useStyles('toggle-switch', css);
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const [isToggled, setToggled] = useSyncedState(toggled);
  const knob = height * 0.8;

  return (
    <div ref={ref} className={cx('fwc-toggle-switch', className)} style={style}>
      <label
        className="fwc-toggle-switch-label"
        onClick={(ev) => {
          ev.preventDefault();
          setToggled(!isToggled);
          onToggle?.(!isToggled);
        }}
      >
        <input type="checkbox" checked={isToggled} readOnly />
        <span className="fwc-toggle-switch-track" style={{ borderRadius: width }}>
          <span
            className="fwc-toggle-switch-knob"
            style={{
              width: knob,
              height: knob,
              left: height * 0.1,
              top: height * 0.1,
              transform: isToggled ? `translateX(${width - height}px)` : undefined,
            }}
          />
        </span>
      </label>
    </div>
  );
}

export default ToggleSwitch;
