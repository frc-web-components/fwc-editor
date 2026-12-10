import { clamp, cx, num, useElementSize, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-gauge {
  display: inline-block;
  width: 200px;
  height: 200px;
}
.fwc-gauge-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.fwc-gauge svg {
  display: block;
  width: 100%;
}
.fwc-gauge-dial {
  fill: none;
  stroke-width: 3;
  stroke: var(--frc-gauge-color, rgb(221, 221, 221));
}
.fwc-gauge-value {
  fill: none;
  stroke-width: 3;
  stroke: var(--frc-gauge-fill-color, rgb(47, 180, 200));
}
.fwc-gauge-value-text {
  fill: var(--frc-gauge-text-color, rgb(100, 100, 100));
  font-family: sans-serif;
  font-size: 1em;
}
`;

// The dial is a 270° arc of radius 40 in a 100 by 100 view box, open at the bottom.
const RADIUS = 40;
const START_ANGLE = 135;
const END_ANGLE = 45;
const SPAN = 360 - Math.abs(START_ANGLE - END_ANGLE);

function point(angle: number) {
  const rad = (angle * Math.PI) / 180;
  return {
    x: Math.round((50 + RADIUS * Math.cos(rad)) * 1000) / 1000,
    y: Math.round((50 + RADIUS * Math.sin(rad)) * 1000) / 1000,
  };
}

function arc(startAngle: number, endAngle: number, largeArc: number): string {
  const start = point(startAngle);
  const end = point(endAngle);
  return `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

export interface GaugeProps extends StyleProps {
  /** The value at the start of the dial. */
  min?: number;
  /** The value at the end of the dial. */
  max?: number;
  /** The value to show. */
  value?: number;
}

/** A value on a round dial, with the value written in the middle. */
export function Gauge({ min = 0, max = 100, value = 0, className, style }: GaugeProps) {
  useStyles('gauge', css);
  const [ref, size] = useElementSize<HTMLDivElement>();
  const lo = Math.min(num(min), num(max));
  const hi = Math.max(num(min), num(max));
  const val = clamp(num(value), lo, hi);
  const angle = ((hi === lo ? 0 : (val - lo) / (hi - lo)) * SPAN);

  return (
    <div ref={ref} className={cx('fwc-gauge', className)} style={style}>
      <div className="fwc-gauge-container">
        <div style={{ width: Math.min(size.width, size.height) }}>
          <svg viewBox="0 0 100 100">
            <path className="fwc-gauge-dial" d={arc(START_ANGLE, END_ANGLE, SPAN <= 180 ? 0 : 1)} />
            <text
              className="fwc-gauge-value-text"
              x={50}
              y={50}
              textAnchor="middle"
              alignmentBaseline="middle"
              dominantBaseline="central"
            >
              {Math.round(val)}
            </text>
            <path className="fwc-gauge-value" d={arc(START_ANGLE, START_ANGLE + angle, angle <= 180 ? 0 : 1)} />
          </svg>
        </div>
      </div>
    </div>
  );
}

export default Gauge;
