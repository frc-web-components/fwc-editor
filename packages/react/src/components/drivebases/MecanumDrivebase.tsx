import type { ReactNode } from 'react';
import * as CurvedArrow from './curvedArrow.js';
import type { ArrowShape } from './curvedArrow.js';
import { DrivebaseSvg, Shapes, SpeedBar, StoppedX, clampSpeed, drivebaseCss, frameSize } from './shared.js';
import { cx, useStyles } from '../util.js';
import type { Size, StyleProps } from '../util.js';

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
  useStyles('drivebases', drivebaseCss);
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
