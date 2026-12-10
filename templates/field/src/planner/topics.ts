// NetworkTables keys the planner reads and writes, and the settings it starts with.
//
// The route is published under /FieldPlanner when you press "Send to robot". Poses
// are [x meters, y meters, heading degrees], measured from the blue alliance wall as
// WPILib's Field2d does. To read them in robot code (Java):
//
//   NetworkTable planner = NetworkTableInstance.getDefault().getTable("FieldPlanner");
//   double[] start = planner.getEntry("Start Pose").getDoubleArray(new double[0]);
//   double[] waypoints = planner.getEntry("Waypoints").getDoubleArray(new double[0]);
//   for (int i = 0; i + 2 < waypoints.length; i += 3) {
//     Pose2d pose = new Pose2d(waypoints[i], waypoints[i + 1], Rotation2d.fromDegrees(waypoints[i + 2]));
//   }
export const TOPICS = {
  /** The robot's pose from a WPILib Field2d: SmartDashboard.putData("Field", field). */
  robotPose: '/SmartDashboard/Field/Robot',
  /** Where the route starts: [x, y, heading]. Reset the robot's odometry here before running it. */
  startPose: '/FieldPlanner/Start Pose',
  /** The waypoints after the start: [x, y, heading] for each, one after another, as a Field2d object is. */
  waypoints: '/FieldPlanner/Waypoints',
} as const;

/** The field to start on, by game name (see the Field component's game list). The planner's menu changes it. */
export const DEFAULT_GAME = 'Rebuilt';

/** The robot's frame with bumpers, in meters. */
export const ROBOT_SIZE = { length: 0.9, width: 0.9 };
