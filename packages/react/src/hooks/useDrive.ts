import { useMemo } from 'react';
import { tableKey } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { num } from './values.js';

/** A motor's output. WPILib 2027 calls it a velocity and 2026 a speed. */
function motor(topics: Record<string, unknown>, name: string): number {
  return num(topics[`${name} Motor Velocity`] ?? topics[`${name} Motor Speed`]);
}

/** Each side's output, from -1 to 1. */
export interface DifferentialDriveState {
  leftMotorSpeed: number;
  rightMotorSpeed: number;
}

/**
 * A WPILib DifferentialDrive, such as "/SmartDashboard/Drive" or, in WPILib 2027,
 * "/Telemetry/Drive". Spread the result into <DifferentialDrivebase>.
 */
export function useDifferentialDrive(key: string): DifferentialDriveState {
  const topics = useNTSubtree(tableKey(key));
  return useMemo(() => ({ leftMotorSpeed: motor(topics, 'Left'), rightMotorSpeed: motor(topics, 'Right') }), [topics]);
}

/** Each wheel's output, from -1 to 1. */
export interface MecanumDriveState {
  frontLeftMotorSpeed: number;
  frontRightMotorSpeed: number;
  rearLeftMotorSpeed: number;
  rearRightMotorSpeed: number;
}

/**
 * A WPILib MecanumDrive, such as "/SmartDashboard/Drive" or, in WPILib 2027,
 * "/Telemetry/Drive". Spread the result into <MecanumDrivebase>.
 */
export function useMecanumDrive(key: string): MecanumDriveState {
  const topics = useNTSubtree(tableKey(key));
  return useMemo(
    () => ({
      frontLeftMotorSpeed: motor(topics, 'Front Left'),
      frontRightMotorSpeed: motor(topics, 'Front Right'),
      rearLeftMotorSpeed: motor(topics, 'Rear Left'),
      rearRightMotorSpeed: motor(topics, 'Rear Right'),
    }),
    [topics],
  );
}
