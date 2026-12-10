import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useWpilibWsStore } from '@frc-web-components/react';

/** The port WPILib's simulator serves its WebSocket on. */
export const DEFAULT_PORT = 3300;

interface SimAddress {
  hostname: string;
  port: number;
  setAddress: (hostname: string, port: number) => void;
}

/** Where the simulator is. Remembered in localStorage between visits. */
export const useSimAddress = create<SimAddress>()(
  persist(
    (set) => ({
      hostname: 'localhost',
      port: DEFAULT_PORT,
      setAddress: (hostname, port) => set({ hostname, port }),
    }),
    {
      name: 'frc-sim-dashboard-address',
      partialize: ({ hostname, port }) => ({ hostname, port }),
    },
  ),
);

/**
 * Parses "host" or "host:port". Returns null for text that isn't one.
 */
export function parseAddress(text: string): { hostname: string; port: number } | null {
  const match = /^\s*([A-Za-z0-9.-]+)(?::(\d{1,5}))?\s*$/.exec(text);
  if (!match) return null;
  const port = match[2] === undefined ? DEFAULT_PORT : Number(match[2]);
  return port > 0 && port < 65536 ? { hostname: match[1], port } : null;
}

/**
 * Keeps the connection to the simulator open while the app is shown, to the
 * address in the title bar. The client retries until the simulator is running.
 */
export function useSimConnection() {
  const hostname = useSimAddress((s) => s.hostname);
  const port = useSimAddress((s) => s.port);
  const connect = useWpilibWsStore((s) => s.connect);
  const disconnect = useWpilibWsStore((s) => s.disconnect);

  useEffect(() => connect({ hostname, port }), [hostname, port, connect]);
  useEffect(() => disconnect, [disconnect]);
}
