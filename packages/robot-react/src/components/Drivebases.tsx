import { useId } from 'react';
import type { ReactNode } from 'react';
import { Axis } from './Axis.js';
import * as CurvedArrow from './curvedArrow.js';
import type { ArrowShape } from './curvedArrow.js';
import { clamp, cx, num, useElementSize, useStyles } from './util.js';
import type { Size, StyleProps } from './util.js';

const css = `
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
.fwc-swerve-drivebase {
  display: inline-block;
  width: 300px;
  height: auto;
  overflow: visible;
}
.fwc-swerve-drivebase svg {
  display: block;
  width: 100%;
  overflow: visible;
}
.fwc-swerve-drivebase-base,
.fwc-swerve-drivebase-arrow,
.fwc-swerve-drivebase-module {
  stroke: var(--frc-swerve-drive-color, currentColor);
}
`;

const PADDING = 20;
const VERTICAL_PADDING = 20;

function mapRange(x: number, minIn: number, maxIn: number, minOut: number, maxOut: number) {
  return ((x - minIn) * (maxOut - minOut)) / (maxIn - minIn) + minOut;
}

function clampSpeed(value: number) {
  return clamp(num(value), -1, 1);
}

/** A motor's speed, from -1 to 1, as a vertical bar filled up or down from the middle. */
function SpeedBar({ value }: { value: number }) {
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

function Shapes({ shapes }: { shapes: ArrowShape[] }) {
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

function StoppedX({ width }: { width: number }) {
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
function frameSize({ width, height }: Size): Size {
  return { width: width - (width * 0.13 + PADDING) * 2, height: height - VERTICAL_PADDING * 2 };
}

function DrivebaseSvg({ children }: { children: (size: Size) => ReactNode }) {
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

function differentialMotion(left: number, right: number, size: Size): ReactNode {
  // Barely moving. Curved arrows look odd at small radii, so show an X.
  if (Math.abs(left) <= 0.05 && Math.abs(right) <= 0.05) {
    return <StoppedX width={size.width * 0.2} />;
  }

  const frame = frameSize(size);
  // Half the narrowest dimension, less some padding so the arrow doesn't touch the frame.
  const maxRadius = Math.min(frame.width, frame.height) / 2 - 8;
  const headSize = 8;
  let arrow: ArrowShape[];

  if (Math.abs(left - right) <= 0.001) {
    // Moving more or less straight. A threshold, rather than left === right, avoids
    // floating-point trouble with huge radii and tiny arc lengths.
    arrow = CurvedArrow.createStraight(Math.abs(left * maxRadius), (-Math.sign(left) * Math.PI) / 2, 0, headSize);
  } else {
    const pi = Math.PI;
    const moment = (right - left) / 2;
    const avgSpeed = (left + right) / 2;
    const turnRadius = avgSpeed / moment;

    if (Math.abs(turnRadius) >= 1) {
      // Mostly forward or backward, curving to one side.
      const arcSign = -Math.sign(turnRadius); // +1 if the arc is to the left of the frame, -1 if to the right
      const startAngle = ((arcSign + 1) * pi) / 2;
      const radius = Math.abs(turnRadius * maxRadius);
      arrow = CurvedArrow.create(startAngle, radius, arcSign * avgSpeed * maxRadius, arcSign * radius, headSize);
    } else {
      // Turning about a point inside the frame.
      const turnSign = Math.sign(left - right); // positive for clockwise
      if (turnRadius === 0) {
        // Rotating about the center of the frame.
        const radius = Math.max(left, right) * maxRadius;
        const start = moment < 0 ? pi : 0;
        arrow = CurvedArrow.createPolar(start, radius, turnSign * pi, 0, headSize);
      } else {
        const dominant = turnRadius < 0 ? left : right;
        const secondary = turnRadius < 0 ? right : left;
        const radius = Math.abs(dominant) * maxRadius;
        const centerX = -turnRadius * radius;
        const angle = mapRange(secondary / dominant, 0, -1, 0.5, pi);
        const start = turnRadius < 0 ? pi : 0;
        arrow = CurvedArrow.createPolar(start, radius, turnSign * angle, centerX, headSize);
      }
    }
  }

  return (
    <g className="fwc-drivebase-arrow">
      <Shapes shapes={arrow} />
    </g>
  );
}

export interface DifferentialDrivebaseProps extends StyleProps {
  /** Left side speed, from -1 to 1. */
  leftMotorSpeed?: number;
  /** Right side speed, from -1 to 1. */
  rightMotorSpeed?: number;
}

/** A differential drive: each side's speed and an arrow for the way the robot is moving. */
export function DifferentialDrivebase({ leftMotorSpeed = 0, rightMotorSpeed = 0, className, style }: DifferentialDrivebaseProps) {
  useStyles('drivebases', css);
  const left = clampSpeed(leftMotorSpeed);
  const right = clampSpeed(rightMotorSpeed);
  return (
    <div className={cx('fwc-drivebase', 'fwc-differential-drivebase', className)} style={style}>
      <div className="fwc-drivebase-container">
        <SpeedBar value={left} />
        <DrivebaseSvg>{(size) => differentialMotion(left, right, size)}</DrivebaseSvg>
        <SpeedBar value={right} />
      </div>
    </div>
  );
}

function mecanumMotion(fl: number, fr: number, rl: number, rr: number, size: Size): ReactNode {
  const frame = frameSize(size);
  const vectorRadius = Math.min(frame.width, frame.height) / 2 - 16;
  const direction = { x: (fl - fr - rl + rr) / 4, y: (fl + fr + rl + rr) / 4 };
  const moment = (-fl + fr - rl + rr) / 4;
  const magnitude = Math.hypot(direction.x, direction.y);
  const angle = Math.atan2(direction.y, direction.x);

  if (Math.abs(moment) <= 0.01 && magnitude <= 0.01) {
    return <StoppedX width={size.width * 0.2} />;
  }

  const shapes: ArrowShape[] = [];
  if (Math.abs(moment) > 0.01) {
    shapes.push(...CurvedArrow.createPolar(0, vectorRadius, -moment * Math.PI, 0, 8));
    shapes.push(...CurvedArrow.createPolar(Math.PI, vectorRadius, -moment * Math.PI, 0, 8));
  }
  if (magnitude > 0.01) {
    shapes.push(...CurvedArrow.createStraight(magnitude * vectorRadius, -angle, 0, 8));
  }
  return (
    <g className="fwc-drivebase-arrow">
      <Shapes shapes={shapes} />
    </g>
  );
}

export interface MecanumDrivebaseProps extends StyleProps {
  /** Front left wheel speed, from -1 to 1. */
  frontLeftMotorSpeed?: number;
  /** Front right wheel speed, from -1 to 1. */
  frontRightMotorSpeed?: number;
  /** Rear left wheel speed, from -1 to 1. */
  rearLeftMotorSpeed?: number;
  /** Rear right wheel speed, from -1 to 1. */
  rearRightMotorSpeed?: number;
}

/** A mecanum drive: each wheel's speed and arrows for the way the robot is moving and turning. */
export function MecanumDrivebase({
  frontLeftMotorSpeed = 0,
  frontRightMotorSpeed = 0,
  rearLeftMotorSpeed = 0,
  rearRightMotorSpeed = 0,
  className,
  style,
}: MecanumDrivebaseProps) {
  useStyles('drivebases', css);
  const fl = clampSpeed(frontLeftMotorSpeed);
  const fr = clampSpeed(frontRightMotorSpeed);
  const rl = clampSpeed(rearLeftMotorSpeed);
  const rr = clampSpeed(rearRightMotorSpeed);
  return (
    <div className={cx('fwc-drivebase', 'fwc-mecanum-drivebase', className)} style={style}>
      <div className="fwc-drivebase-container">
        <div className="fwc-drivebase-speed-pair">
          <SpeedBar value={fl} />
          <SpeedBar value={rl} />
        </div>
        <DrivebaseSvg>{(size) => mecanumMotion(fl, fr, rl, rr, size)}</DrivebaseSvg>
        <div className="fwc-drivebase-speed-pair">
          <SpeedBar value={fr} />
          <SpeedBar value={rr} />
        </div>
      </div>
    </div>
  );
}

const MODULE_RADIUS = 35;

/** Where an angle lands on the unit circle, with 0° at the top. */
function unitCircle(angleDeg: number, counterClockwise = false): [number, number] {
  const unitAngle = (-(angleDeg - 90) * Math.PI) / 180;
  const x = counterClockwise ? -Math.cos(unitAngle) : Math.cos(unitAngle);
  return [x, Math.sin(unitAngle)];
}

export interface SwerveDrivebaseProps extends StyleProps {
  /** How many modules there are. */
  moduleCount?: number;
  /** Each module's position from the center of the robot, as [x, y] pairs one after another. */
  wheelLocations?: readonly number[];
  /** Each module's measured state, as [rotation, velocity] pairs one after another. Drawn in blue. */
  measuredStates?: readonly number[];
  /** Each module's desired state, as [rotation, velocity] pairs one after another. Drawn in red. */
  desiredStates?: readonly number[];
  /** The robot's heading. */
  robotRotation?: number;
  /** The fastest a module can go, for scaling the velocity arrows. */
  maxSpeed?: number;
  /** The unit of the rotations. */
  rotationUnit?: 'radians' | 'degrees';
  /** The distance between the left and right modules. */
  sizeLeftRight?: number;
  /** The distance between the front and back modules. */
  sizeFrontBack?: number;
}

/** A swerve drive: each module's measured and desired direction and speed. */
export function SwerveDrivebase({
  moduleCount = 4,
  wheelLocations = [1, -1, 1, 1, -1, -1, -1, 1],
  measuredStates = [0, 0, 0, 0, 0, 0, 0, 0],
  desiredStates = [0, 0, 0, 0, 0, 0, 0, 0],
  robotRotation = 0,
  maxSpeed = 1,
  rotationUnit = 'radians',
  sizeLeftRight = 2,
  sizeFrontBack = 2,
  className,
  style,
}: SwerveDrivebaseProps) {
  useStyles('drivebases', css);
  const id = useId().replace(/:/g, '');
  const [ref, size] = useElementSize<HTMLDivElement>();
  const toDeg = (value: number) => (rotationUnit === 'degrees' ? num(value) : (num(value) * 180) / Math.PI);
  const width = size.width;
  const height = (width * num(sizeFrontBack, 2)) / (num(sizeLeftRight, 2) || 1);

  const directionIndicator = (clipId: string, rotation: number, color: string) => {
    const deg = toDeg(rotation);
    const [x1, y1] = unitCircle(deg - 15, true);
    const [x2, y2] = unitCircle(deg + 15, true);
    return (
      <>
        <defs>
          <clipPath id={clipId}>
            <path d={`M ${-x1 * 60},${y1 * 60} L 0,0 ${-x2 * 60},${y2 * 60}`} fill="white" />
          </clipPath>
        </defs>
        <circle r={MODULE_RADIUS - 2.5} fill={color} strokeWidth={0} clipPath={`url(#${clipId})`} />
      </>
    );
  };

  const velocityIndicator = (maskId: string, rotation: number, velocity: number, color: string) => {
    let arrowLength = clamp((100 * num(velocity)) / (num(maxSpeed, 1) || 1), -100, 100);
    arrowLength += MODULE_RADIUS * Math.sign(arrowLength);
    arrowLength *= -1;
    const length = Math.abs(arrowLength);
    return (
      <>
        <defs>
          <mask id={maskId}>
            <circle r={300} fill="white" />
            <circle r={MODULE_RADIUS + 2.5} fill="black" />
          </mask>
        </defs>
        <g transform={`rotate(${-toDeg(rotation) + (arrowLength < 0 ? 180 : 0)})`} mask={`url(#${maskId})`}>
          <rect width={5} height={length} fill={color} />
          <path d={`M -17.5,${length - 20} L 2.5,${length} L 22.5,${length - 20}`} stroke={color} strokeWidth={5} fill="none" />
        </g>
      </>
    );
  };

  const modules = Array.from({ length: Math.max(0, Math.floor(num(moduleCount, 4))) }, (_, i) => {
    const location = [num(wheelLocations[i * 2]), num(wheelLocations[i * 2 + 1])];
    const y = (height / 2) * (1 - location[0]) + MODULE_RADIUS * Math.sign(location[0]);
    const x = (width / 2) * (location[1] + 1) - MODULE_RADIUS * Math.sign(location[1]);
    const [desiredRotation, desiredVelocity] = [num(desiredStates[i * 2]), num(desiredStates[i * 2 + 1])];
    const [measuredRotation, measuredVelocity] = [num(measuredStates[i * 2]), num(measuredStates[i * 2 + 1])];
    const prefix = `${id}-module-${i}`;
    return (
      <g key={i} transform={`translate(${x}, ${y})`}>
        <circle className="fwc-swerve-drivebase-module" r={MODULE_RADIUS} strokeWidth={5} fill="none" />
        {directionIndicator(`${prefix}-measured-clip`, measuredRotation, 'blue')}
        {directionIndicator(`${prefix}-desired-clip`, desiredRotation, 'red')}
        {velocityIndicator(`${prefix}-measured-velocity`, measuredRotation, measuredVelocity, 'blue')}
        {velocityIndicator(`${prefix}-desired-velocity`, desiredRotation, desiredVelocity, 'red')}
      </g>
    );
  });

  return (
    <div ref={ref} className={cx('fwc-swerve-drivebase', className)} style={style}>
      <svg width={width} height={height}>
        <g style={{ transformOrigin: `${width / 2}px ${height / 2}px`, transform: `rotate(${-toDeg(robotRotation)}deg)` }}>
          <rect className="fwc-swerve-drivebase-base" rx={MODULE_RADIUS} width={width} height={height} strokeWidth={5} fill="none" />
          {modules}
          <line className="fwc-swerve-drivebase-arrow" x1={width / 2} y1={70} x2={width / 2} y2={height - 30} strokeWidth={5} />
          <path
            className="fwc-swerve-drivebase-arrow"
            d={`M ${width / 2 - 30},100 L ${width / 2},70 L ${width / 2 + 30},100`}
            strokeWidth={5}
            fill="none"
          />
        </g>
      </svg>
    </div>
  );
}
