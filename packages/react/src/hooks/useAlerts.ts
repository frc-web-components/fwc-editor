import { useMemo } from 'react';
import { tableKey } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { strings } from './values.js';

export interface AlertsState {
  errors: readonly string[];
  warnings: readonly string[];
  infos: readonly string[];
}

/**
 * The alerts that are active, from a group of WPILib 2026's Alert class. The default group
 * is "/SmartDashboard/Alerts". For the NetworkAlerts component: `<NetworkAlerts {...alerts} />`.
 *
 * WPILib 2027's Alert class doesn't publish them to NetworkTables. A robot can still
 * publish string arrays named errors, warnings and infos in a table of its own.
 */
export function useAlerts(key = '/SmartDashboard/Alerts'): AlertsState {
  const topics = useNTSubtree(tableKey(key));
  return useMemo(
    () => ({ errors: strings(topics.errors), warnings: strings(topics.warnings), infos: strings(topics.infos) }),
    [topics],
  );
}
