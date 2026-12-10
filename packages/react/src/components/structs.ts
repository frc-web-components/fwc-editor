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
