import { buttonCss } from './ToggleButton.js';
import { cx, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-toggle-group {
  display: inline-flex;
  flex-direction: column;
  width: 150px;
  height: 300px;
  gap: 0;
  font-family: sans-serif;
  font-size: 16px;
  letter-spacing: 0.5px;
}
.fwc-toggle-group.fwc-horizontal {
  flex-direction: row;
}
.fwc-toggle-group.fwc-toggle-group > button {
  flex: 1;
  border-radius: 0;
  padding: 0;
}
.fwc-relay {
  display: inline-block;
  width: 150px;
  height: 300px;
}
.fwc-relay > .fwc-toggle-group {
  width: 100%;
  height: 100%;
}
`;

export interface ToggleGroupProps extends StyleProps {
  /** The buttons' labels. */
  options?: readonly string[];
  /** The selected option. When it isn't one of the options, the first is shown as selected. */
  value?: string;
  /** Stack the buttons vertically or lay them out in a row. */
  direction?: 'vertical' | 'horizontal';
  /** Called with the option that was clicked. */
  onChange?: (value: string) => void;
}

/** A row or column of buttons with one pressed in at a time. */
export function ToggleGroup({
  options = ['On', 'Off'],
  value = '',
  direction = 'vertical',
  onChange,
  className,
  style,
}: ToggleGroupProps) {
  useStyles('toggle-button', buttonCss);
  useStyles('toggle-group', css);
  const [selected, setSelected] = useSyncedState(value);
  const shown = options.includes(selected) ? selected : (options[0] ?? '');

  return (
    <div
      className={cx('fwc-toggle-group', direction === 'horizontal' && 'fwc-horizontal', className)}
      style={style}
      role="group"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={shown === option ? 'fwc-toggled' : undefined}
          aria-pressed={shown === option}
          onClick={() => {
            setSelected(option);
            onChange?.(option);
          }}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

const RELAY_OPTIONS = ['Off', 'On', 'Forward', 'Reverse'] as const;

export type RelayValue = (typeof RELAY_OPTIONS)[number];

export interface RelayProps extends StyleProps {
  /** The relay's state. */
  value?: RelayValue;
  /** Stack the buttons vertically or lay them out in a row. */
  direction?: 'vertical' | 'horizontal';
  /** Called with the state that was clicked. */
  onChange?: (value: RelayValue) => void;
}

/** Off, On, Forward and Reverse buttons for a relay. */
export function Relay({ value = 'Off', direction = 'vertical', onChange, className, style }: RelayProps) {
  useStyles('toggle-group', css);
  return (
    <div className={cx('fwc-relay', className)} style={style}>
      <ToggleGroup
        options={RELAY_OPTIONS}
        value={value}
        direction={direction}
        onChange={(option) => onChange?.(option as RelayValue)}
      />
    </div>
  );
}

export default ToggleGroup;
