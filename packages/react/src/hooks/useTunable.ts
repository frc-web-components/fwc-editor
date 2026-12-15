import { useCallback } from 'react';
import useNt4Store from '../store/useNt4Store.js';
import { tune } from './publish.js';

/**
 * A WPILib 2027 tunable, such as "/Tunables/Shooter/kP": its value on the robot, and a
 * function that asks the robot to change it.
 *
 * ```tsx
 * const [kP = 0, setKP] = useTunable<number>('/Tunables/Shooter/kP');
 * ```
 *
 * It reads and writes like useNTValue, and also handles robust tunables, which use one
 * topic for the robot's value and another for new ones. A robust tunable's value only
 * changes here once the robot has taken the new one.
 */
export function useTunable<T>(key: string, defaultValue?: T): [T | undefined, (value: T) => void] {
  const value = useNt4Store((s) => (s.topics[`${key}/value`] ?? s.topics[key])?.value as T | undefined);
  const setValue = useCallback((newValue: T) => tune(key, newValue), [key]);
  return [value ?? defaultValue, setValue];
}
