import { useEffect, useState } from 'react';
import { parseTeamNumber, useNTConnection } from '@frc-web-components/react';

// Connects to your robot. The components don't change: the hooks read the same
// NetworkTables data whichever robot it comes from. topics.ts says what to publish.
export function YourRobot() {
  // The robot to connect to: 'localhost' is a robot program running in simulation on
  // this computer, and a team number is that team's robot.
  const [address, setAddress] = useState('localhost');
  const { isConnected, connect, disconnect } = useNTConnection();
  useEffect(() => {
    connect(address);
    return disconnect;
  }, [address, connect, disconnect]);

  return (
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
  );
}
