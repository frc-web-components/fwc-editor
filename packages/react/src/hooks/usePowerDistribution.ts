import { useCallback, useMemo } from 'react';
import { tableKey, tune } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { bool, num } from './values.js';

export interface PowerDistributionState {
  /** Whether the robot has published it. */
  exists: boolean;
  /** The battery's voltage. */
  voltage: number;
  /** The current of every channel together, in amps. */
  totalCurrent: number;
  /** Each channel's current in amps, by channel number. */
  currents: readonly number[];
  /** Whether the switchable channel is on. */
  switchableChannel: boolean;
  /** Turns the switchable channel on or off. Only WPILib 2026 listens for it. */
  setSwitchableChannel: (on: boolean) => void;
}

/**
 * A WPILib PowerDistribution (a PDP or PDH), such as "/SmartDashboard/PDH" or, in WPILib
 * 2027, "/Telemetry/PDH": the battery's voltage and what each channel draws.
 */
export function usePowerDistribution(key: string): PowerDistributionState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);
  const setSwitchableChannel = useCallback((on: boolean) => tune(`${table}/SwitchableChannel`, on, 'boolean'), [table]);

  return useMemo(() => {
    // WPILib 2027 publishes the currents as one array, and 2026 as a topic for each channel.
    const currents: number[] = [];
    if (Array.isArray(topics.Current)) currents.push(...topics.Current.map((current) => num(current)));
    else for (let i = 0; `Chan${i}` in topics; i++) currents.push(num(topics[`Chan${i}`]));
    return {
      exists: topics.Voltage !== undefined,
      voltage: num(topics.Voltage),
      totalCurrent: num(topics.TotalCurrent),
      currents,
      switchableChannel: bool(topics.SwitchableChannel),
      setSwitchableChannel,
    };
  }, [topics, setSwitchableChannel]);
}
