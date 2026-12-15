import { useCallback, useMemo } from 'react';
import { publish } from './publish.js';
import { useNTValue } from './useNetworkTables.js';
import { useNTSubtree } from './useNTTree.js';

const PREFERENCES_TABLE = '/Preferences';

export type PreferenceValue = string | number | boolean;

/** Preference values by name. A nested record is a subtable. */
export type PreferenceValues = {
  [name: string]: PreferenceValues | PreferenceValue;
};

function isPreference(value: unknown): value is PreferenceValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

export interface PreferencesState {
  /** Every preference's value by its name, such as "Arm/kP", in order. */
  preferences: Readonly<Record<string, PreferenceValue>>;
  /** Changes a preference by its name, or adds one. The robot saves it. */
  setPreference: (name: string, value: PreferenceValue) => void;
}

/**
 * The robot's preferences: the values WPILib's Preferences class saves on the robot. For
 * the Preferences component: `<Preferences preferences={preferences} onChange={setPreference} />`.
 */
export function usePreferences(): PreferencesState {
  const topics = useNTSubtree(PREFERENCES_TABLE);
  const setPreference = useCallback((name: string, value: PreferenceValue) => publish(`${PREFERENCES_TABLE}/${name}`, value), []);
  const preferences = useMemo(() => {
    const entries = Object.entries(topics).filter(
      (entry): entry is [string, PreferenceValue] =>
        // Names starting with "." describe the table, such as ".type".
        isPreference(entry[1]) && !entry[0].split('/').some((part) => part.startsWith('.')),
    );
    return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
  }, [topics]);
  return { preferences, setPreference };
}

/**
 * One of the robot's preferences by its name, such as "Arm/kP", and a function that
 * changes it. Works like useNTValue.
 */
export function usePreference<T extends PreferenceValue>(name: string, defaultValue?: T): [T | undefined, (value: T) => void] {
  return useNTValue<T>(`${PREFERENCES_TABLE}/${name}`, defaultValue);
}
