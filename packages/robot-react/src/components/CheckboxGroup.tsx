import { useId } from 'react';
import { cx, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-checkbox-group {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  font-family: sans-serif;
  font-size: 15px;
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.fwc-checkbox-group > legend {
  padding: 0;
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 500;
  opacity: 0.8;
}
.fwc-checkbox-group-options {
  display: flex;
  flex-direction: column;
  gap: 4px 16px;
}
.fwc-checkbox-group-horizontal .fwc-checkbox-group-options {
  flex-direction: row;
  flex-wrap: wrap;
}
.fwc-checkbox-group-options label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.fwc-checkbox-group-options input {
  margin: 0;
  width: 16px;
  height: 16px;
}
.fwc-checkbox-group:disabled {
  opacity: 0.6;
}
`;

export interface CheckboxGroupProps extends StyleProps {
  /** Disable every checkbox. */
  disabled?: boolean;
  /** Text above the checkboxes. */
  label?: string;
  /** One checkbox per option. */
  options?: readonly string[];
  /** The checked options. */
  selected?: readonly string[];
  /** Stack the checkboxes vertically or lay them out in a row. */
  direction?: 'vertical' | 'horizontal';
  /** Called with the checked options, in the order of `options`, when one is clicked. */
  onChange?: (selected: string[]) => void;
}

/** A set of checkboxes, any number of which can be checked. */
export function CheckboxGroup({
  disabled = false,
  label = '',
  options = [],
  selected = [],
  direction = 'vertical',
  onChange,
  className,
  style,
}: CheckboxGroupProps) {
  useStyles('checkbox-group', css);
  const [checked, setChecked] = useSyncedState(selected, JSON.stringify(selected));
  const id = useId();

  return (
    <fieldset
      className={cx('fwc-checkbox-group', direction === 'horizontal' && 'fwc-checkbox-group-horizontal', className)}
      style={style}
      disabled={disabled}
    >
      {label && <legend>{label}</legend>}
      <div className="fwc-checkbox-group-options">
        {options.map((option, index) => (
          <label key={option} htmlFor={`${id}-${index}`}>
            <input
              id={`${id}-${index}`}
              type="checkbox"
              checked={checked.includes(option)}
              onChange={(ev) => {
                const next = options.filter((o) => (o === option ? ev.target.checked : checked.includes(o)));
                setChecked(next);
                onChange?.(next);
              }}
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default CheckboxGroup;
