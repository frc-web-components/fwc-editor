// What the differential and mecanum drivebases share: their styles, the speed bars on
// their sides, and the frame with wheels that their motion arrows are drawn inside.
import type { ReactNode } from 'react';
import { Axis } from '../Axis.js';
import type { ArrowShape } from './curvedArrow.js';
import { clamp, num, useElementSize } from '../util.js';
import type { Size } from '../util.js';

export const drivebaseCss = `
.fwc-drivebase {
  display: inline-block;
  width: 400px;
  height: 300px;
  padding: 0 10px;
  font-family: sans-serif;
}
.fwc-drivebase-container {
  height: 100%;
  width: 100%;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
}
.fwc-drivebase-svg {
  overflow: visible;
  flex: 1;
  height: 100%;
  min-width: 0;
}
.fwc-drivebase-svg .fwc-drivebase-x {
  stroke: rgb(50, 50, 255);
  stroke-width: 2;
}
.fwc-drivebase-svg .fwc-drivebase-arrow line,
.fwc-drivebase-svg .fwc-drivebase-arrow path {
  stroke: rgb(50, 50, 255);
  stroke-width: 2;
  fill: none;
}
.fwc-drivebase-svg .fwc-drivebase-arrow polygon {
  stroke: rgb(50, 50, 255);
  fill: rgb(50, 50, 255);
}
.fwc-drivebase-drivetrain {
  fill: none;
}
.fwc-differential-drivebase .fwc-drivebase-drivetrain {
  stroke: var(--frc-differential-drivebase-drivetrain-color, currentColor);
}
.fwc-mecanum-drivebase .fwc-drivebase-drivetrain {
  stroke: var(--frc-mecanum-drivebase-drivetrain-color, currentColor);
}
.fwc-drivebase-speed-pair {
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
}
.fwc-drivebase-speed {
  display: flex;
  height: 100%;
  flex-direction: row;
  align-items: center;
  margin-left: 30px;
}
.fwc-drivebase-speed-pair > .fwc-drivebase-speed {
  height: 48%;
}
.fwc-drivebase-speed > .fwc-axis {
  width: 10px;
  height: calc(100% - 35px);
}
.fwc-drivebase-bar {
  position: relative;
  height: calc(100% - 30px);
  width: 20px;
  border-radius: 3px;
  margin: 15px 0;
  background: var(--frc-bar-background, #ddd);
}
.fwc-drivebase-foreground {
  position: absolute;
  width: 20px;
  background: var(--frc-bar-foreground, lightblue);
  border-radius: 3px;
}
`;

const PADDING = 20;
const VERTICAL_PADDING = 20;

export function mapRange(x: number, minIn: number, maxIn: number, minOut: number, maxOut: number) {
  return ((x - minIn) * (maxOut - minOut)) / (maxIn - minIn) + minOut;
}

export function clampSpeed(value: number) {
  return clamp(num(value), -1, 1);
}

/** A motor's speed, from -1 to 1, as a vertical bar filled up or down from the middle. */
export function SpeedBar({ value }: { value: number }) {
  const val = clampSpeed(value);
  const height = `${(Math.abs(val) / 2) * 100}%`;
  return (
    <div className="fwc-drivebase-speed">
      <Axis vertical ticks={5} min={1} max={-1} />
      <div className="fwc-drivebase-bar">
        <div
          className="fwc-drivebase-foreground"
          style={val > 0 ? { height, top: 'auto', bottom: '50%' } : { height, top: '50%', bottom: 'auto' }}
        />
      </div>
    </div>
  );
}

export function Shapes({ shapes }: { shapes: ArrowShape[] }) {
  return (
    <>
      {shapes.map((shape, i) => {
        if (shape.type === 'line') return <line key={i} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} />;
        if (shape.type === 'path') return <path key={i} d={shape.d} />;
        return <polygon key={i} points={shape.points} />;
      })}
    </>
  );
}

export function StoppedX({ width }: { width: number }) {
  const h = width / 2;
  return (
    <g className="fwc-drivebase-x">
      <line x1={-h} y1={-h} x2={h} y2={h} />
      <line x1={-h} y1={h} x2={h} y2={-h} />
    </g>
  );
}

/** The frame and four wheels of a drivebase, drawn to fill the SVG. */
function Drivetrain({ width, height }: Size) {
  const wheelWidth = width * 0.13;
  const wheelRadius = Math.min(width * 0.13, height * 0.15);
  const right = width - wheelWidth - PADDING;
  const bottom = height - wheelRadius * 2 - VERTICAL_PADDING;
  const wheel = (x: number, y: number) => <rect width={wheelWidth} height={wheelRadius * 2} x={x} y={y} />;
  return (
    <g className="fwc-drivebase-drivetrain">
      <rect
        width={Math.max(0, width - (wheelWidth + PADDING) * 2)}
        height={Math.max(0, height - VERTICAL_PADDING * 2)}
        x={wheelWidth + PADDING}
        y={VERTICAL_PADDING}
      />
      {wheel(PADDING, VERTICAL_PADDING)}
      {wheel(right, VERTICAL_PADDING)}
      {wheel(PADDING, bottom)}
      {wheel(right, bottom)}
    </g>
  );
}

/** The space inside the frame that motion arrows have to fit in. */
export function frameSize({ width, height }: Size): Size {
  return { width: width - (width * 0.13 + PADDING) * 2, height: height - VERTICAL_PADDING * 2 };
}

/** An SVG that fills its space with a drivetrain, and the motion drawn by `children` centered on it. */
export function DrivebaseSvg({ children }: { children: (size: Size) => ReactNode }) {
  const [ref, size] = useElementSize<SVGSVGElement>();
  return (
    <svg ref={ref} className="fwc-drivebase-svg">
      {size.width > 0 && (
        <>
          <g transform={`translate(${size.width / 2}, ${size.height / 2})`}>{children(size)}</g>
          <Drivetrain {...size} />
        </>
      )}
    </svg>
  );
}
