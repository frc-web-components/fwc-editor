import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ConnectionMode = 'simulation' | 'robot';

export interface ConnectionSettings {
  mode: ConnectionMode;
  /** Only set to a valid team number, so robot mode always has an address. */
  teamNumber: number | null;
  setMode: (mode: ConnectionMode) => void;
  setTeamNumber: (teamNumber: number) => void;
}

/** FRC team numbers are positive and (so far) at most five digits. */
export function parseTeamNumber(text: string): number | null {
  if (!/^\d{1,5}$/.test(text.trim())) return null;
  const n = Number(text);
  return n > 0 ? n : null;
}

/**
 * The address handed to the NT4 client: "localhost" for a simulated robot, or the
 * team number, which the client turns into the roboRIO's 10.TE.AM.2 address.
 */
export function addressFor(mode: ConnectionMode, teamNumber: number | null): string {
  return mode === 'robot' && teamNumber !== null ? String(teamNumber) : 'localhost';
}

// Remembered in localStorage between visits. Where storage is unavailable (such as
// a sandboxed preview), the settings still work for the current session.
export const useConnectionSettings = create<ConnectionSettings>()(
  persist(
    (set, get) => ({
      mode: 'simulation',
      teamNumber: null,
      setMode: (mode) => {
        if (mode === 'robot' && get().teamNumber === null) return;
        set({ mode });
      },
      setTeamNumber: (teamNumber) => set({ teamNumber }),
    }),
    {
      name: 'frc-dashboard-connection',
      partialize: ({ mode, teamNumber }) => ({ mode, teamNumber }),
    },
  ),
);
