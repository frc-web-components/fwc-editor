import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { parseTeamNumber, useNt4Store, useNTConnection } from '@frc-web-components/react';
import { FlywheelCharts } from './FlywheelCharts';
import type { FlywheelSample } from './FlywheelCharts';

// Charts your robot's flywheel (or any motor you control by speed), read from NetworkTables.
//
// Publish these from your robot code every loop, such as in your subsystem's periodic():
//
//   Telemetry.log("Shooter/Target", targetRpm);                       // the speed you're asking for
//   Telemetry.log("Shooter/Speed", speedRpm);                         // the encoder's speed, in rpm
//   Telemetry.log("Shooter/Voltage", motorVoltage);                   // the voltage sent to the motor
//   Telemetry.log("Shooter/Current", motorCurrent);                   // the motor's current, in amps
//   Telemetry.log("Shooter/Battery", RobotController.getBatteryVoltage());
//
// They show up in the table /Telemetry/Shooter. (SmartDashboard.putNumber("Shooter/Speed", ...)
// works too: then the table is /SmartDashboard/Shooter.)
//
// This is the part to copy for charts of your own: read() looks up each topic's newest
// value. useHistory (in FlywheelCharts) calls it 60 times a second and keeps the list
// of samples the charts draw.

export function YourRobot() {
  // The robot to connect to: 'localhost' is a robot program running in simulation on
  // this computer, and a team number is that team's robot.
  const [address, setAddress] = useState('localhost');
  const { isConnected, connect, disconnect } = useNTConnection();
  useEffect(() => {
    connect(address);
    return disconnect;
  }, [address, connect, disconnect]);

  // The table the values are in.
  const [table, setTable] = useState('/Telemetry/Shooter');

  function read(): FlywheelSample {
    // getState() reads the store without re-rendering this component when it changes.
    const topics = useNt4Store.getState().topics;
    const number = (name: string) => {
      const value = topics[`${table}/${name}`]?.value;
      return typeof value === 'number' ? value : undefined;
    };
    return {
      target: number('Target'),
      speed: number('Speed'),
      voltage: number('Voltage'),
      current: number('Current'),
      battery: number('Battery'),
    };
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 }}>
        <TextField
          label="Team number"
          placeholder="Blank for simulation"
          size="small"
          // Connect when you press Enter or click away, not on every key, so it
          // doesn't try to connect to "2" and "25" on the way to "254".
          onBlur={(e) => setAddress(String(parseTeamNumber(e.target.value) ?? 'localhost'))}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).blur()}
        />
        <TextField label="Table" size="small" value={table} onChange={(e) => setTable(e.target.value)} />
        <Typography>{isConnected ? `Connected to ${address}.` : `Connecting to ${address}...`}</Typography>
      </Box>

      <FlywheelCharts read={read} />
    </Box>
  );
}
