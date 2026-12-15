// Where the components find their data in NetworkTables. Match these to your robot code.
//
// These are the keys for WPILib 2026, where SmartDashboard.putData("Arm PID", controller)
// publishes the table /SmartDashboard/Arm PID.
//
// In WPILib 2027 there are two ways to publish an object, and the hooks read both:
//   Telemetry.log("Arm", arm)                /Telemetry/Arm      for showing only
//   Tunables.publish("Arm PID", controller)  /Tunables/Arm PID   can be changed too
// So the chooser and the command go under /Tunables, and the rest under /Telemetry. The PID
// controller needs both: /Tunables has its gains, and /Telemetry its error.
export const TOPICS = {
  /** A SendableChooser: SmartDashboard.putData("Auto Chooser", chooser). */
  autoChooser: '/SmartDashboard/Auto Chooser',
  /** A PIDController: SmartDashboard.putData("Arm PID", controller). */
  armPid: '/SmartDashboard/Arm PID',
  /** A command: SmartDashboard.putData("Raise Arm", arm.raise()). */
  raiseArm: '/SmartDashboard/Raise Arm',
  /** A subsystem: SmartDashboard.putData("Arm", arm). */
  arm: '/SmartDashboard/Arm',
  /** SmartDashboard.putBoolean("Arm Raised", arm.isRaised()). */
  armRaised: '/SmartDashboard/Arm Raised',
  /** SmartDashboard.putNumber("Battery Voltage", RobotController.getBatteryVoltage()). */
  batteryVoltage: '/SmartDashboard/Battery Voltage',
  /** SmartDashboard.putNumber("Match Time", DriverStation.getMatchTime()). */
  matchTime: '/SmartDashboard/Match Time',
  /** WPILib 2026's Alert class publishes here by itself. 2027's doesn't publish alerts. */
  alerts: '/SmartDashboard/Alerts',
  /** A camera's name: CameraServer.startAutomaticCapture("Front", 0). */
  camera: 'Front',
} as const;

// The match info and the preferences have no key here, because WPILib always publishes
// them in the same place.
