import { cx, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-toggle-button {
  display: inline-block;
  width: 100px;
  height: 50px;
  font-family: sans-serif;
  font-size: 16px;
  letter-spacing: 0.5px;
}
.fwc-toggle-button > button,
.fwc-toggle-group > button {
  width: 100%;
  height: 100%;
  margin: 0;
  border: none;
  border-radius: 4px;
  font-size: inherit;
  font-family: inherit;
  letter-spacing: inherit;
  background: var(--frc-button-background-color, rgb(230, 230, 230));
  color: var(--frc-button-text-color, black);
}
.fwc-toggle-button > button.fwc-toggled,
.fwc-toggle-group > button.fwc-toggled {
  background: var(--frc-button-toggled-background-color, black);
  color: var(--frc-button-toggled-text-color, white);
  font-weight: bold;
}
`;

export interface ToggleButtonProps extends StyleProps {
  /** Whether the button is pressed in. */
  toggled?: boolean;
  /** Ignore clicks. */
  disabled?: boolean;
  /** The button's text. */
  label?: string;
  /** Called with the new state when the button is clicked. */
  onToggle?: (toggled: boolean) => void;
}

/** A button that stays pressed in until it's clicked again. */
export function ToggleButton({ toggled = false, disabled = false, label = 'Button', onToggle, className, style }: ToggleButtonProps) {
  useStyles('toggle-button', css);
  const [isToggled, setToggled] = useSyncedState(toggled);

  return (
    <div className={cx('fwc-toggle-button', className)} style={style}>
      <button
        type="button"
        className={isToggled ? 'fwc-toggled' : undefined}
        aria-pressed={isToggled}
        onClick={() => {
          if (disabled) return;
          setToggled(!isToggled);
          onToggle?.(!isToggled);
        }}
      >
        {label}
      </button>
    </div>
  );
}

export default ToggleButton;

export { css as buttonCss };
