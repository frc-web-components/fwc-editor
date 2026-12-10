import type { ReactNode } from 'react';
import * as CurvedArrow from './curvedArrow.js';
import type { ArrowShape } from './curvedArrow.js';
import { DrivebaseSvg, Shapes, SpeedBar, StoppedX, clampSpeed, drivebaseCss, frameSize, mapRange } from './shared.js';
import { cx, useStyles } from '../util.js';
import type { Size, StyleProps } from '../util.js';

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
  useStyles('drivebases', drivebaseCss);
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
