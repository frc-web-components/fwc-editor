import { useEffect } from 'react';
import { addressFor, useConnectionSettings, useNt4Store } from '@frc-web-components/robot-react';

/** Keeps the NT4 client connected to the address chosen in the connection settings. */
export function useRobotConnection() {
  const address = useConnectionSettings((s) => addressFor(s.mode, s.teamNumber));
  const connect = useNt4Store((s) => s.connect);
  useEffect(() => connect(address), [address, connect]);
}
