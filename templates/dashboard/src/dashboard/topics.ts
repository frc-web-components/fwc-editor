// NetworkTables keys the dashboard reads. The Alerts group is published by WPILib's
// Alert class. The rest are examples: match them to what your robot code puts on
// SmartDashboard. (The match panel has no key here: useDriverStation finds what WPILib's
// DriverStation class publishes.)
export const TOPICS = {
  alerts: '/SmartDashboard/Alerts',
  autoChooser: '/SmartDashboard/Auto Chooser',
  /** Seconds left in the current period: SmartDashboard.putNumber("Match Time", DriverStation.getMatchTime()). */
  matchTime: '/SmartDashboard/Match Time',
  /** A WPILib Field2d: SmartDashboard.putData("Field", field). */
  field: '/SmartDashboard/Field',
  /** Field image to draw, by game name (see the Field component's game list). */
  fieldGame: 'Rebuilt',
  /** Robot heading in degrees. */
  heading: '/SmartDashboard/Heading',
  batteryVoltage: '/SmartDashboard/Battery Voltage',
  indicators: [
    { label: 'Has Game Piece', key: '/SmartDashboard/Has Game Piece' },
    { label: 'Target Visible', key: '/SmartDashboard/Target Visible' },
    { label: 'Shooter Ready', key: '/SmartDashboard/Shooter Ready' },
  ],
} as const;
