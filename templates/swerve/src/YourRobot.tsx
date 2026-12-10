import { useEffect, useState } from 'react';
import { parseTeamNumber, SwerveDrivebase, useNTConnection, useSwerveDrive } from '@frc-web-components/react';
import type { SwerveDrivebaseProps } from '@frc-web-components/react';

// Shows your robot's swerve drive, read from NetworkTables.
//
// YAGSL 2027 and YAMS publish everything this needs: set your swerve drive's
// telemetry verbosity to LOW or higher. They put it in the table
// /Mechanisms/<your drive's name>, such as /Mechanisms/swerve.
//
// Writing your own swerve code? Publish these topics in a table of your own, and type
// its name in the box below. Angles are in radians and speeds in meters per second.
// Modules go in the order front left, front right, back left, back right.
//
//   .type              string                  "SwerveDrive"
//   states/current     SwerveModuleVelocity[]  the modules' measured states
//   states/desired     SwerveModuleVelocity[]  the modules' desired states
//   rotation           Rotation2d              the robot's heading
//   maxModuleVelocity  double                  the modules' top speed
//   chassis/current    ChassisVelocities       the robot's speeds, relative to itself (optional)
//
// (In WPILib 2026 they're SwerveModuleState[] and ChassisSpeeds.) SwerveDrivebase's props
// are these same structs, so in the FWC editor you can also preview SwerveDrivebase and
// drag these topics from the Topics tab straight onto its props.
//
// useSwerveDrive also reads YAGSL's older /SmartDashboard/swerve table, and a
// "SwerveDrive" sendable with "Front Left Angle", "Front Left Velocity" and so on.

// options are SwerveDrivebase props from the display options in App.tsx.
export function YourRobot({ options }: { options: SwerveDrivebaseProps }) {
  // The robot to connect to: 'localhost' is a robot program running in simulation on
  // this computer, and a team number is that team's robot.
  const [address, setAddress] = useState('localhost');
  const { isConnected, connect, disconnect } = useNTConnection();
  useEffect(() => {
    connect(address);
    return disconnect;
  }, [address, connect, disconnect]);

  // The table your swerve drive publishes to.
  const [table, setTable] = useState('/Mechanisms/swerve');

  // Reads the table and turns it into SwerveDrivebase props.
  const drive = useSwerveDrive(table);
  const found = drive.measuredStates !== undefined;

  return (
    <div>
      <p>
        <label>
          Team number{' '}
          <input
            placeholder="Blank for simulation"
            // Connect when you press Enter or click away, not on every key, so it
            // doesn't try to connect to "2" and "25" on the way to "254".
            onBlur={(e) => setAddress(String(parseTeamNumber(e.target.value) ?? 'localhost'))}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </label>{' '}
        {isConnected ? `Connected to ${address}.` : `Connecting to ${address}...`}
      </p>
      <p>
        <label>
          Table <input value={table} onChange={(e) => setTable(e.target.value)} />
        </label>{' '}
        {isConnected && !found && 'Nothing in this table yet.'}
      </p>

      {/*
        The table's props first, then the display options, so the options win.
        You can set any other SwerveDrivebase prop here too, such as maxSpeed.
      */}
      <SwerveDrivebase {...drive} {...options} style={{ width: 360 }} />
    </div>
  );
}
