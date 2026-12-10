import { NumberBar } from './NumberBar.js';
import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-3-axis-accelerometer {
  display: inline-flex;
  flex-direction: column;
  height: auto;
  font-family: sans-serif;
  width: 300px;
}
.fwc-3-axis-accelerometer-row {
  width: 100%;
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}
.fwc-3-axis-accelerometer-row:last-child {
  margin-bottom: 0;
}
.fwc-3-axis-accelerometer-row label {
  width: 10px;
  padding-top: 2px;
  font-weight: bold;
  text-transform: uppercase;
  color: var(--frc-3-axis-accelerometer-label-color, currentColor);
}
.fwc-3-axis-accelerometer-row > .fwc-number-bar {
  width: 100%;
  flex: 1;
}
`;

export interface ThreeAxisAccelerometerProps extends StyleProps {
  /** Acceleration along X. */
  x?: number;
  /** Acceleration along Y. */
  y?: number;
  /** Acceleration along Z. */
  z?: number;
  /** The value at the left end of each bar. */
  min?: number;
  /** The value at the right end of each bar. */
  max?: number;
  /** The value the bars fill from. */
  center?: number;
  /** Digits after the decimal point. */
  precision?: number;
  /** Hide the values written on the bars. */
  hideText?: boolean;
  /** Labeled ticks on the axis under the Z bar. 0 hides the axis. */
  numTickMarks?: number;
  /** Text after each value. */
  unit?: string;
}

/** X, Y and Z acceleration as three bars. */
export function ThreeAxisAccelerometer({
  x = 0,
  y = 0,
  z = 0,
  min = -1,
  max = 1,
  center = 0,
  precision = 2,
  hideText = false,
  numTickMarks = 3,
  unit = 'g',
  className,
  style,
}: ThreeAxisAccelerometerProps) {
  useStyles('3-axis-accelerometer', css);
  const row = (axis: 'x' | 'y' | 'z', value: number, ticks: number) => (
    <div className="fwc-3-axis-accelerometer-row">
      <label>{axis}</label>
      <NumberBar
        value={value || 0}
        min={min}
        max={max}
        center={center}
        precision={precision}
        hideText={hideText}
        numTickMarks={ticks}
        unit={unit}
      />
    </div>
  );

  return (
    <div className={cx('fwc-3-axis-accelerometer', className)} style={style}>
      {row('x', x, 0)}
      {row('y', y, 0)}
      {row('z', z, numTickMarks)}
    </div>
  );
}

export default ThreeAxisAccelerometer;
