import { cx, num, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-label {
  display: inline;
  font-size: inherit;
  font-family: inherit;
  font-weight: inherit;
  text-align: inherit;
  margin: 0;
  padding: 0;
  color: var(--frc-label-text-color, currentColor);
}
`;

export interface LabelProps extends StyleProps {
  /** The text to show. */
  text?: string;
}

/** Text in the theme's label color. */
export function Label({ text = '', className, style }: LabelProps) {
  useStyles('label', css);
  return (
    <span className={cx('fwc-label', className)} style={style}>
      {text}
    </span>
  );
}

export interface NumberLabelProps extends StyleProps {
  /** The number to show. */
  value?: number;
  /** Digits after the decimal point. */
  precision?: number;
}

/** A number with a fixed number of decimal places. */
export function NumberLabel({ value = 0, precision = 2, className, style }: NumberLabelProps) {
  useStyles('label', css);
  return (
    <span className={cx('fwc-label', className)} style={style}>
      {num(value).toFixed(Math.min(100, Math.max(0, Math.floor(num(precision, 2)))))}
    </span>
  );
}
