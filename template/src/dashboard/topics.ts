// NetworkTables keys the dashboard reads. /FMSInfo is published by WPILib's
// DriverStation class and the Alerts group by WPILib's Alert class. The rest are
// examples: match them to what your robot code puts on SmartDashboard.
export const TOPICS = {
  fmsInfo: '/FMSInfo',
  alerts: '/SmartDashboard/Alerts',
  autoChooser: '/SmartDashboard/Auto Chooser',
  /** Seconds left in the current period: SmartDashboard.putNumber("Match Time", DriverStation.getMatchTime()). */
  matchTime: '/SmartDashboard/Match Time',
  /** Robot heading in degrees. */
  heading: '/SmartDashboard/Heading',
  batteryVoltage: '/SmartDashboard/Battery Voltage',
  indicators: [
    { label: 'Has Game Piece', key: '/SmartDashboard/Has Game Piece' },
    { label: 'Target Visible', key: '/SmartDashboard/Target Visible' },
    { label: 'Shooter Ready', key: '/SmartDashboard/Shooter Ready' },
  ],
} as const;
