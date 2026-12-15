// Reads a swerve drive's telemetry from NetworkTables, in the form of SwerveDrivebase's props.
//
// Three layouts are read, all into the same form:
//
// - The swerve drive telemetry standard of YAMS, which YAGSL 2027 publishes through and
//   Elastic's Swerve Drive widget reads (Elastic PR #399). The table is
//   Mechanisms/<drive name>, with ".type" = "SwerveDrive" and these structs, which go
//   straight into the fields of the same types:
//     states/current, states/desired   SwerveModuleVelocity[] (or SwerveModuleState[])
//     rotation (or gyro, or pose)      Rotation2d (Pose2d)
//     maxModuleVelocity                double, in meters per second
//     chassis/current                  ChassisVelocities (or ChassisSpeeds), robot relative
// - YAGSL's older SmartDashboard/swerve table: measuredStates and desiredStates as
//   [angle, speed] pairs, robotRotation, rotationUnit, maxSpeed and wheelLocations.
// - A "SwerveDrive" sendable of your own, as Elastic's docs show it, with "Front Left
//   Angle", "Front Left Velocity" and so on for each module, and "Robot Angle", in radians.
//
// Modules are in the order front left, front right, back left, back right.
import { useMemo } from 'react';
import type { ChassisSpeeds, Rotation2d, SwerveModuleState, Translation2d } from '../structs.js';
import { tableKey } from './publish.js';
import { useNTTree } from './useNTTree.js';
import type { NTNode } from './useNTTree.js';
import { isRecord } from './values.js';

/** What a swerve drive's table says, in the form of SwerveDrivebase's props. Spread it into <SwerveDrivebase>. */
export interface SwerveDriveTelemetry {
  /** Each module's measured state, in the order of `moduleLocations`. */
  measuredStates?: readonly SwerveModuleState[];
  /** Each module's desired state, in the same order. */
  desiredStates?: readonly SwerveModuleState[];
  /** The robot's heading. */
  robotRotation?: Rotation2d;
  /** Where each module is on the robot. Only YAGSL's older table has it. */
  moduleLocations?: readonly Translation2d[];
  /** The fastest a module can go, in meters per second. */
  maxSpeed?: number;
  /** How fast the robot is moving, relative to itself. */
  chassisSpeeds?: ChassisSpeeds;
  /** False for a table with no desired states. */
  showDesiredStates?: boolean;
}

const BASIC_MODULES = ['Front Left', 'Front Right', 'Back Left', 'Back Right'];

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function rotation(value: unknown): Rotation2d | undefined {
  return isRecord(value) && finite(value.value) !== undefined ? (value as unknown as Rotation2d) : undefined;
}

function moduleStates(value: unknown): SwerveModuleState[] | undefined {
  return Array.isArray(value) && value.every((s) => isRecord(s) && rotation(s.angle)) ? (value as SwerveModuleState[]) : undefined;
}

function chassisSpeeds(value: unknown): ChassisSpeeds | undefined {
  return isRecord(value) && finite(value.vx) !== undefined ? (value as unknown as ChassisSpeeds) : undefined;
}

function numbers(value: unknown): number[] | undefined {
  return Array.isArray(value) && value.every((v) => typeof v === 'number') ? (value as number[]) : undefined;
}

/** Module states from [angle, speed] pairs one after another, with angles in radians. */
function fromPairs(pairs: readonly number[] | undefined, toRadians = 1): SwerveModuleState[] | undefined {
  if (!pairs) return undefined;
  const states: SwerveModuleState[] = [];
  for (let i = 0; i + 1 < pairs.length; i += 2) states.push({ angle: { value: pairs[i] * toRadians }, speed: pairs[i + 1] });
  return states;
}

/** The value of the topic at `path` below `node`, such as "states/current". */
function valueAt(node: NTNode, path: string): unknown {
  let current: NTNode | undefined = node;
  for (const part of path.split('/')) current = current?.children[part];
  return current?.hasValue ? current.value : undefined;
}

/** Reads any of the three layouts above from the tree of a swerve drive's table. */
export function readSwerveDrive(tree: NTNode): SwerveDriveTelemetry {
  const at = (path: string) => valueAt(tree, path);

  // The YAMS standard: its structs are already in the props' form.
  const current = moduleStates(at('states/current'));
  const desired = moduleStates(at('states/desired'));
  if (current || desired) {
    const pose = at('pose');
    const maxSpeed = finite(at('maxModuleVelocity'));
    return {
      measuredStates: current,
      desiredStates: desired,
      robotRotation: rotation(at('rotation')) ?? rotation(at('gyro')) ?? (isRecord(pose) ? rotation(pose.rotation) : undefined),
      maxSpeed: maxSpeed && maxSpeed > 0 ? maxSpeed : undefined,
      chassisSpeeds: chassisSpeeds(at('chassis/current')),
    };
  }

  // A SwerveDrive sendable with a pair of properties for each module.
  if (at(`${BASIC_MODULES[0]} Angle`) !== undefined) {
    const robotAngle = finite(at('Robot Angle'));
    return {
      measuredStates: BASIC_MODULES.map((name) => ({
        angle: { value: finite(at(`${name} Angle`)) ?? 0 },
        speed: finite(at(`${name} Velocity`)) ?? 0,
      })),
      // The sendable has no desired states.
      showDesiredStates: false,
      robotRotation: robotAngle === undefined ? undefined : { value: robotAngle },
    };
  }

  // YAGSL's older table, with its angles in rotationUnit.
  const toRadians = at('rotationUnit') === 'degrees' ? Math.PI / 180 : 1;
  const robotRotation = finite(at('robotRotation'));
  // Pairs of [front, right], so y, which is to the left, is the second one turned around.
  const locations = numbers(at('wheelLocations')) ?? [];
  const moduleLocations: Translation2d[] = [];
  for (let i = 0; i + 1 < locations.length; i += 2) moduleLocations.push({ x: locations[i], y: -locations[i + 1] });
  return {
    measuredStates: fromPairs(numbers(at('measuredStates')), toRadians),
    desiredStates: fromPairs(numbers(at('desiredStates')), toRadians),
    robotRotation: robotRotation === undefined ? undefined : { value: robotRotation * toRadians },
    maxSpeed: finite(at('maxSpeed')),
    moduleLocations: moduleLocations.length ? moduleLocations : undefined,
  };
}

/**
 * Reads a swerve drive's table, such as "/Mechanisms/swerve" (YAMS and YAGSL 2027) or
 * "/SmartDashboard/swerve" (older YAGSL), from NetworkTables. Spread the result into
 * <SwerveDrivebase>. Props you set after the spread win over it.
 */
export function useSwerveDrive(table: string): SwerveDriveTelemetry {
  const tree = useNTTree(tableKey(table));
  return useMemo(() => readSwerveDrive(tree), [tree]);
}
