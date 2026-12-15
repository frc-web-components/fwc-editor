import * as CurvedArrow from './curvedArrow.js';
import type { ArrowShape } from './curvedArrow.js';
import { Shapes } from './shared.js';
import { clamp, cx, num, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';
import type { ChassisSpeeds, Rotation2d, SwerveModuleState, Translation2d } from '../../structs.js';

const css = `
.fwc-swerve-drivebase {
  display: inline-block;
  width: 300px;
  height: auto;
  overflow: visible;
}
.fwc-swerve-drivebase svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}
.fwc-swerve-drivebase-base,
.fwc-swerve-drivebase-arrow,
.fwc-swerve-drivebase-module {
  stroke: var(--frc-swerve-drive-color, currentColor);
  fill: none;
}
.fwc-swerve-drivebase-arrow {
  stroke-linecap: round;
  stroke-linejoin: round;
}
.fwc-swerve-drivebase-measured {
  color: var(--frc-swerve-drive-measured-color, blue);
}
.fwc-swerve-drivebase-desired {
  color: var(--frc-swerve-drive-desired-color, red);
}
.fwc-swerve-drivebase-state path {
  stroke: currentColor;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.fwc-swerve-drivebase-measured .fwc-swerve-drivebase-wedge {
  fill: currentColor;
  stroke: none;
}
.fwc-swerve-drivebase-desired .fwc-swerve-drivebase-wedge {
  stroke-width: 3;
}
.fwc-swerve-drivebase-chassis {
  color: var(--frc-swerve-drive-chassis-color, #16a34a);
}
.fwc-swerve-drivebase-chassis line,
.fwc-swerve-drivebase-chassis path {
  stroke: currentColor;
  stroke-width: 4;
  stroke-linecap: round;
  fill: none;
}
.fwc-swerve-drivebase-chassis polygon {
  stroke: currentColor;
  stroke-linejoin: round;
  fill: currentColor;
}
`;

// The drawing is laid out in these units and scaled to the element's width by its viewBox.
const WIDTH = 300;
const MODULE_RADIUS = 35;
const STROKE = 5;
/** The longest a module's velocity arrow gets, past the edge of its circle. */
const MAX_ARROW = 100;
/** How far either side of the module angle its wedge reaches, in degrees. */
const WEDGE_HALF_ANGLE = 15;
/** The top module speed when none is given, in meters per second: about a typical swerve module's free speed. */
export const DEFAULT_MAX_SPEED = 4.5;

export interface SwerveDrivebaseProps extends StyleProps {
  /**
   * Each module's measured state, as a struct array of SwerveModuleVelocity (WPILib 2027) or
   * SwerveModuleState (2026), in the order of `moduleLocations`. Drawn filled, in blue.
   */
  measuredStates?: readonly SwerveModuleState[];
  /** Each module's desired state, in the same form as `measuredStates`. Drawn as an outline, in red, when given. */
  desiredStates?: readonly SwerveModuleState[];
  /** The robot's heading, as a Rotation2d struct. The drawing turns with it. */
  robotRotation?: Rotation2d;
  /**
   * Where each module is on the robot, as Translation2d structs: x forward and y to the left,
   * in meters. Only the proportions matter, and they set the frame's shape. The default is
   * a square robot's four corners, in WPILib's usual order: front left, front right, back
   * left, back right.
   */
  moduleLocations?: readonly Translation2d[];
  /** The fastest a module can go, in meters per second. Velocity arrows are full length at this speed. */
  maxSpeed?: number;
  /**
   * How fast the robot is moving, relative to itself, as a ChassisVelocities (WPILib 2027) or
   * ChassisSpeeds (2026) struct. Drawn from the center of the robot, in green.
   */
  chassisSpeeds?: ChassisSpeeds;
  /** The turn rate at which the arrows for `chassisSpeeds`' omega are longest, in radians per second. */
  maxAngularSpeed?: number;
  /** Whether to draw the desired states. */
  showDesiredStates?: boolean;
  /** Whether the drawing turns with `robotRotation`. Off, the front of the robot always points up. */
  showRobotRotation?: boolean;
  /** Degrees to turn the whole drawing counterclockwise. Use 180 to see the robot as the red alliance's drivers do. */
  angleOffset?: number;
}

/** The corners of a square robot: front left, front right, back left, back right. */
const SQUARE: readonly Translation2d[] = [
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

const toDeg = (radians: unknown) => (num(radians) * 180) / Math.PI;

/** A module state's angle, in degrees, and its velocity, from either year's struct. */
function readState(state: SwerveModuleState | undefined): { deg: number; velocity: number } {
  return { deg: toDeg(state?.angle?.value), velocity: num(state?.velocity ?? state?.speed) };
}

/** The point at `deg` degrees clockwise from straight up, `radius` from the origin. */
function fromTop(deg: number, radius: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [radius * Math.sin(rad), -radius * Math.cos(rad)];
}

/**
 * One module's angle, as a wedge, and its velocity, as an arrow, both turned `deg`
 * counterclockwise. `speed` is the velocity as a fraction of the top speed.
 */
function ModuleState({ kind, deg, speed }: { kind: 'measured' | 'desired'; deg: number; speed: number }) {
  const wedgeRadius = MODULE_RADIUS - STROKE / 2;
  const [x1, y1] = fromTop(-WEDGE_HALF_ANGLE, wedgeRadius);
  const [x2, y2] = fromTop(WEDGE_HALF_ANGLE, wedgeRadius);

  // A velocity arrow pointing up, from the outside of the module's circle, turned around
  // when the module drives backward.
  const length = clamp(MAX_ARROW * Math.abs(speed), 0, MAX_ARROW);
  const start = MODULE_RADIUS + STROKE / 2;
  const tip = -(start + length);
  const head = Math.min(20, length);
  const arrowWidth = kind === 'measured' ? STROKE : 3;

  return (
    <g className={`fwc-swerve-drivebase-state fwc-swerve-drivebase-${kind}`} transform={`rotate(${-deg})`}>
      <path className="fwc-swerve-drivebase-wedge" d={`M 0,0 L ${x1},${y1} A ${wedgeRadius} ${wedgeRadius} 0 0 1 ${x2},${y2} Z`} />
      {length >= 1 && (
        <path
          transform={speed < 0 ? 'rotate(180)' : undefined}
          strokeWidth={arrowWidth}
          d={`M 0,${-start} L 0,${tip} M ${-head * 0.875},${tip + head} L 0,${tip} L ${head * 0.875},${tip + head}`}
        />
      )}
    </g>
  );
}

/** Arrows from the center of the robot for its speed, relative to itself, and its turn rate. */
function chassisMotion(vx: number, vy: number, turn: number, width: number, height: number): ArrowShape[] {
  const shapes: ArrowShape[] = [];
  const headSize = 12;
  const reach = Math.min(width, height) / 2;

  // The turn, as two arcs around the center. Positive is counterclockwise.
  const sweep = clamp(turn, -1, 1) * 0.8 * Math.PI;
  if (Math.abs(turn) > 0.01) {
    const radius = Math.max(20, reach - MODULE_RADIUS * 2);
    shapes.push(...CurvedArrow.createPolar(0, radius, -sweep, 0, headSize));
    shapes.push(...CurvedArrow.createPolar(Math.PI, radius, -sweep, 0, headSize));
  }

  // The speed, as one straight arrow. Forward is up and leftward is left.
  const speed = clamp(Math.hypot(vx, vy), 0, 1);
  const length = speed * (reach - 15) - headSize;
  if (length > 2) {
    shapes.push(...CurvedArrow.createStraight(length, Math.atan2(-vx, -vy), 0, headSize));
  }
  return shapes;
}

/**
 * A swerve drive: each module's measured and desired direction and speed, and the
 * robot's heading and motion. Read a swerve drive from NetworkTables with useSwerveDrive.
 */
export function SwerveDrivebase({
  measuredStates = [],
  desiredStates = [],
  robotRotation,
  moduleLocations = SQUARE,
  maxSpeed = DEFAULT_MAX_SPEED,
  chassisSpeeds,
  maxAngularSpeed = 2 * Math.PI,
  showDesiredStates = true,
  showRobotRotation = true,
  angleOffset = 0,
  className,
  style,
}: SwerveDrivebaseProps) {
  useStyles('swerve-drivebase', css);
  const speedScale = num(maxSpeed, DEFAULT_MAX_SPEED) || 1;

  // The frame's shape comes from how far the modules are from the center.
  const halfLength = Math.max(0, ...moduleLocations.map((l) => Math.abs(num(l?.x)))) || 1;
  const halfWidth = Math.max(0, ...moduleLocations.map((l) => Math.abs(num(l?.y)))) || 1;
  const width = WIDTH;
  const height = width * clamp(halfLength / halfWidth, 0.25, 4);

  // With no desired states there's nothing to compare against, so draw none.
  const drawDesired = showDesiredStates && desiredStates.length > 0;
  const modules = moduleLocations.map((location, i) => {
    // From -1 to 1 across the frame: front is 1, and so is right.
    const front = num(location?.x) / halfLength;
    const right = -num(location?.y) / halfWidth;
    const y = (height / 2) * (1 - front) + MODULE_RADIUS * Math.sign(front);
    const x = (width / 2) * (right + 1) - MODULE_RADIUS * Math.sign(right);
    const measured = readState(measuredStates[i]);
    const desired = readState(desiredStates[i]);
    return (
      <g key={i} transform={`translate(${x}, ${y})`}>
        <circle className="fwc-swerve-drivebase-module" r={MODULE_RADIUS} strokeWidth={STROKE} />
        <ModuleState kind="measured" deg={measured.deg} speed={measured.velocity / speedScale} />
        {drawDesired && <ModuleState kind="desired" deg={desired.deg} speed={desired.velocity / speedScale} />}
      </g>
    );
  });

  const heading = (showRobotRotation ? toDeg(robotRotation?.value) : 0) + num(angleOffset);
  const center = `${width / 2}, ${height / 2}`;

  let motion;
  if (chassisSpeeds) {
    const turnScale = num(maxAngularSpeed, 2 * Math.PI) || 1;
    const shapes = chassisMotion(
      num(chassisSpeeds.vx) / speedScale,
      num(chassisSpeeds.vy) / speedScale,
      num(chassisSpeeds.omega) / turnScale,
      width,
      height,
    );
    motion = (
      <>
        {/* With the robot's motion in the middle, a chevron on the frame marks the front. */}
        <path
          className="fwc-swerve-drivebase-arrow"
          d={`M ${width / 2 - 20},${STROKE + 18} L ${width / 2},${STROKE + 4} L ${width / 2 + 20},${STROKE + 18}`}
          strokeWidth={STROKE}
        />
        <g className="fwc-swerve-drivebase-chassis" transform={`translate(${center})`}>
          <Shapes shapes={shapes} />
        </g>
      </>
    );
  } else {
    motion = (
      <>
        <line className="fwc-swerve-drivebase-arrow" x1={width / 2} y1={70} x2={width / 2} y2={height - 30} strokeWidth={STROKE} />
        <path
          className="fwc-swerve-drivebase-arrow"
          d={`M ${width / 2 - 30},100 L ${width / 2},70 L ${width / 2 + 30},100`}
          strokeWidth={STROKE}
        />
      </>
    );
  }

  const pad = STROKE / 2;
  return (
    <div className={cx('fwc-swerve-drivebase', className)} style={style}>
      <svg
        viewBox={`${-pad} ${-pad} ${width + pad * 2} ${height + pad * 2}`}
        style={{ aspectRatio: `${width + pad * 2} / ${height + pad * 2}` }}
        role="img"
        aria-label="Swerve drive"
      >
        <g transform={`rotate(${-heading}, ${center})`}>
          <rect className="fwc-swerve-drivebase-base" rx={MODULE_RADIUS} width={width} height={height} strokeWidth={STROKE} />
          {motion}
          {modules}
        </g>
      </svg>
    </div>
  );
}
