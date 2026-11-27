import { useEffect } from 'react';
import useNt4Store from '../store/useNt4Store';
import { addressFor, useConnectionSettings } from '../store/useConnectionSettings';

/** Keeps the NT4 client connected to the address chosen in the connection settings. */
export function useRobotConnection() {
  const address = useConnectionSettings((s) => addressFor(s.mode, s.teamNumber));
  const connect = useNt4Store((s) => s.connect);
  useEffect(() => connect(address), [address, connect]);
}
