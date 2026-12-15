// WPILib structs as the NetworkTables client decodes them, so a struct topic's value can
// be passed straight to a prop of the same type. Each has the fields of its WPILib
// schema. Angles are in radians, distances in meters and speeds in meters per second.

/** A WPILib Rotation2d ("double value"): an angle in radians, counterclockwise. */
export interface Rotation2d {
  value: number;
}

/** A WPILib Translation2d ("double x;double y"), in meters. On the robot, x is forward and y is to the left. */
export interface Translation2d {
  x: number;
  y: number;
}

/** A WPILib Pose2d ("Translation2d translation;Rotation2d rotation"). */
export interface Pose2d {
  translation: Translation2d;
  rotation: Rotation2d;
}

/**
 * A swerve module's velocity and angle: WPILib 2027's SwerveModuleVelocity ("double
 * velocity;Rotation2d angle") or 2026's SwerveModuleState ("double speed;Rotation2d
 * angle"), in meters per second.
 */
export interface SwerveModuleState {
  angle: Rotation2d;
  /** The module's velocity, in WPILib 2027's SwerveModuleVelocity. */
  velocity?: number;
  /** The module's speed, in WPILib 2026's SwerveModuleState. */
  speed?: number;
}

/**
 * How fast a robot is moving, relative to itself: WPILib 2027's ChassisVelocities or 2026's
 * ChassisSpeeds ("double vx;double vy;double omega"). vx is forward and vy leftward, in
 * meters per second, and omega counterclockwise, in radians per second.
 */
export interface ChassisSpeeds {
  vx: number;
  vy: number;
  omega: number;
}

/** WPILib 2027's name for ChassisSpeeds, with the same fields. */
export type ChassisVelocities = ChassisSpeeds;

/** A WPILib ChassisAccelerations, in meters and radians per second squared. */
export interface ChassisAccelerations {
  ax: number;
  ay: number;
  alpha: number;
}

/**
 * A WPILib SwerveModulePosition ("double distance;Rotation2d angle"): how far the wheel has
 * rolled, in meters, and its angle.
 */
export interface SwerveModulePosition {
  distance: number;
  angle: Rotation2d;
}

/**
 * The two sides of a differential drive: WPILib's DifferentialDriveWheelVelocities (2026's
 * DifferentialDriveWheelSpeeds) and DifferentialDriveWheelPositions.
 */
export interface DifferentialDriveWheels {
  left: number;
  right: number;
}

/**
 * The wheels of a mecanum drive: WPILib's MecanumDriveWheelVelocities (2026's
 * MecanumDriveWheelSpeeds) and MecanumDriveWheelPositions.
 */
export interface MecanumDriveWheels {
  front_left: number;
  front_right: number;
  rear_left: number;
  rear_right: number;
}

/** A WPILib Transform2d, the movement from one pose to another. It has the fields of a Pose2d. */
export type Transform2d = Pose2d;

/** A WPILib Twist2d: a movement along an arc, in meters and radians. */
export interface Twist2d {
  dx: number;
  dy: number;
  dtheta: number;
}

/** A WPILib Quaternion ("double w;double x;double y;double z"). */
export interface Quaternion {
  w: number;
  x: number;
  y: number;
  z: number;
}

/** A WPILib Rotation3d ("Quaternion q"). */
export interface Rotation3d {
  q: Quaternion;
}

/** A WPILib Translation3d, in meters. z is up. */
export interface Translation3d {
  x: number;
  y: number;
  z: number;
}

/**
 * A WPILib Pose3d ("Translation3d translation;Rotation3d rotation"). The Pose3d type of
 * '@frc-web-components/react/field3d' is a different one, with arrays in place of these
 * objects; useField3dPoses gives poses in the form its components take.
 */
export interface Pose3d {
  translation: Translation3d;
  rotation: Rotation3d;
}

/** A WPILib Transform3d, the movement from one pose to another. It has the fields of a Pose3d. */
export type Transform3d = Pose3d;

/** A WPILib Twist3d: a movement along an arc, in meters and radians. */
export interface Twist3d {
  dx: number;
  dy: number;
  dz: number;
  rx: number;
  ry: number;
  rz: number;
}

/** A WPILib Rectangle2d: an area of the field, in meters. */
export interface Rectangle2d {
  center: Pose2d;
  xWidth: number;
  yWidth: number;
}

/** A WPILib Ellipse2d: an area of the field, in meters. */
export interface Ellipse2d {
  center: Pose2d;
  xSemiAxis: number;
  ySemiAxis: number;
}

/** A WPILib TrapezoidProfile.State or ExponentialProfile.State, in the mechanism's units. */
export interface ProfileState {
  position: number;
  velocity: number;
}

/** A WPILib TrapezoidProfile.Constraints, in the mechanism's units. */
export interface TrapezoidProfileConstraints {
  maxVelocity: number;
  maxAcceleration: number;
}

/** One sample of a WPILib 2027 HolonomicTrajectory. usePoses2d reads a list of them as a path. */
export interface HolonomicSample {
  /** Seconds from the start of the trajectory. */
  time: number;
  pose: Pose2d;
  velocity: ChassisVelocities;
  acceleration: ChassisAccelerations;
}

/** One sample of a WPILib 2027 DifferentialTrajectory. */
export interface DifferentialSample extends HolonomicSample {
  leftVelocity: number;
  rightVelocity: number;
}

/**
 * What the Driver Station has told a WPILib 2027 robot, at /DriverStation/ControlWord.
 * useDriverStation reads it with the rest of that table.
 */
export interface ControlWord {
  /** Which op mode is selected. It's rounded: the robot's is a 56-bit number. */
  opModeHash: number;
  robotMode: 'unknown' | 'autonomous' | 'teleoperated' | 'utility';
  enabled: boolean;
  eStop: boolean;
  fmsAttached: boolean;
  dsAttached: boolean;
}
