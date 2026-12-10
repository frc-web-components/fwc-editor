import { clamp, cx, num, useElementSize, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-gyro {
  font-family: sans-serif;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  width: 300px;
  height: auto;
}
.fwc-gyro > div {
  width: 100%;
}
.fwc-gyro svg {
  display: block;
  width: 100%;
}
.fwc-gyro label {
  color: var(--frc-gyro-color, currentColor);
  text-align: center;
  display: block;
  font-size: 16px;
}
.fwc-gyro-edge,
.fwc-gyro-tick {
  stroke: var(--frc-gyro-color, currentColor);
}
.fwc-gyro-edge {
  fill: none;
}
.fwc-gyro-label {
  fill: var(--frc-gyro-color, currentColor);
}
.fwc-gyro-dial-circle {
  fill: var(--frc-gyro-dial-color, blue);
}
.fwc-gyro-dial {
  stroke: var(--frc-gyro-dial-color, blue);
  stroke-width: 3;
}
`;

const LABEL_ANGLES = [0, 45, 90, 135, 180, -135, -90, -45];

/** Where an angle lands on the unit circle, with 0° at the top and angles increasing clockwise. */
function unitCircle(angleDeg: number, counterClockwise = false): [number, number] {
  const unitAngle = (-(angleDeg - 90) * Math.PI) / 180;
  const x = counterClockwise ? -Math.cos(unitAngle) : Math.cos(unitAngle);
  return [x, Math.sin(unitAngle)];
}

export interface GyroProps extends StyleProps {
  /** The heading, in degrees unless `fromRadians` is set. */
  value?: number;
  /** Hide the heading written under the dial. */
  hideLabel?: boolean;
  /** Digits after the decimal point in the heading. */
  precision?: number;
  /** Angles increase counter-clockwise. */
  counterClockwise?: boolean;
  /** `value` is in radians. */
  fromRadians?: boolean;
}

/** A heading on a compass dial. */
export function Gyro({
  value = 0,
  hideLabel = false,
  precision = 2,
  counterClockwise = false,
  fromRadians = false,
  className,
  style,
}: GyroProps) {
  useStyles('gyro', css);
  const [ref, size] = useElementSize<HTMLDivElement>();
  const width = size.width;
  const radius = Math.max(0, width / 2 - 53);
  const angle = fromRadians ? (num(value) * 180) / Math.PI : num(value);
  const [dialX, dialY] = unitCircle(angle, counterClockwise);

  const ticks = (step: number, length: number, strokeWidth: number) => {
    const lines = [];
    for (let a = 0; a < 360; a += step) {
      const [x, y] = unitCircle(a);
      lines.push(
        <line
          key={a}
          className="fwc-gyro-tick"
          strokeWidth={strokeWidth}
          x1={x * radius}
          y1={-y * radius}
          x2={x * (radius + length)}
          y2={-y * (radius + length)}
        />,
      );
    }
    return lines;
  };

  return (
    <div ref={ref} className={cx('fwc-gyro', className)} style={style}>
      <div>
        <svg width={width} height={width}>
          <g transform={`translate(${width / 2},${width / 2})`}>
            <circle className="fwc-gyro-edge" strokeWidth={2} r={radius} />
            <g>{ticks(5, 5, 1)}</g>
            <g>{ticks(45, 10, 2)}</g>
            <g>
              {LABEL_ANGLES.map((labelAngle) => {
                const [x, y] = unitCircle(labelAngle, counterClockwise);
                return (
                  <text
                    key={labelAngle}
                    className="fwc-gyro-label"
                    textAnchor="middle"
                    alignmentBaseline="middle"
                    fontSize={15}
                    x={x * (radius + 30)}
                    y={-y * (radius + 30)}
                  >
                    {`${labelAngle}°`}
                  </text>
                );
              })}
            </g>
            <circle className="fwc-gyro-dial-circle" r={9} />
            <line className="fwc-gyro-dial" x1={0} y1={0} x2={dialX * (radius - 7)} y2={-dialY * (radius - 7)} />
          </g>
        </svg>
        {!hideLabel && <label>{`${angle.toFixed(clamp(Math.floor(num(precision, 2)), 0, 100))}°`}</label>}
      </div>
    </div>
  );
}

export default Gyro;
