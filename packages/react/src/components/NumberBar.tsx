import { Axis } from './Axis.js';
import { Bar } from './Bar.js';
import { clamp, cx, num, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-number-bar {
  display: inline-block;
  width: 300px;
  height: auto;
  font-family: sans-serif;
}
.fwc-number-bar > .fwc-bar {
  display: block;
  width: 100%;
  height: 20px;
  margin: 0;
  border-radius: 3px;
}
.fwc-number-bar > .fwc-axis {
  display: block;
  width: calc(100% - 45px);
  margin: 2px auto 0;
}
.fwc-voltage-view > .fwc-bar .fwc-bar-foreground {
  background: var(--frc-voltage-view-foreground-color, #ffbd2f);
}
`;

export interface NumberBarProps extends StyleProps {
  /** The number to show. */
  value?: number;
  /** The value at the left end. */
  min?: number;
  /** The value at the right end. */
  max?: number;
  /** The value the bar fills from. */
  center?: number;
  /** Digits after the decimal point. */
  precision?: number;
  /** Hide the value written on the bar. */
  hideText?: boolean;
  /** Labeled ticks on the axis under the bar. 0 hides the axis. */
  numTickMarks?: number;
  /** Text after the value, such as "V". */
  unit?: string;
}

/** A number shown as a filled bar, with an axis underneath. */
export function NumberBar({
  value = 0,
  min = -1,
  max = 1,
  center = 0,
  precision = 2,
  hideText = false,
  numTickMarks = 3,
  unit = '',
  className,
  style,
}: NumberBarProps) {
  useStyles('number-bar', css);
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);

  return (
    <div className={cx('fwc-number-bar', className)} style={style}>
      <Bar value={value} min={lo} max={hi} center={center}>
        {!hideText && `${num(value).toFixed(clamp(Math.floor(num(precision, 2)), 0, 100))} ${unit}`}
      </Bar>
      {numTickMarks > 0 && <Axis ticks={numTickMarks} min={lo} max={hi} unit={unit} />}
    </div>
  );
}

/** A voltage shown as a bar, from 0 to 5 V unless set otherwise. */
export function VoltageView({ min = 0, max = 5, unit = 'V', className, ...props }: NumberBarProps) {
  useStyles('number-bar', css);
  return <NumberBar min={min} max={max} unit={unit} className={cx('fwc-voltage-view', className)} {...props} />;
}

/** One axis of an accelerometer, in g. */
export function Accelerometer({ unit = 'g', ...props }: NumberBarProps) {
  return <NumberBar unit={unit} {...props} />;
}

export default NumberBar;
