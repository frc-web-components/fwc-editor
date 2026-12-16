import { useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import useNt4Store from '../store/useNt4Store.js';
import { publish } from './publish.js';

/** The NetworkTables connection: its status, address, whether it's mock data, and connect and disconnect. */
export function useNTConnection() {
  const isConnected = useNt4Store((state) => state.isConnected);
  const address = useNt4Store((state) => state.address);
  const isMock = useNt4Store((state) => state.isMock);
  const connect = useNt4Store((state) => state.connect);
  const disconnect = useNt4Store((state) => state.disconnect);
  return { isConnected, address, isMock, connect, disconnect };
}

/**
 * A topic's value, and a function that publishes a new one.
 *
 * ```tsx
 * const [speed = 0] = useNTValue<number>('/SmartDashboard/Speed');
 * const [enabled = false, setEnabled] = useNTValue<boolean>('/SmartDashboard/Intake Enabled');
 * ```
 *
 * New values are published as the topic's own type. For a topic nobody has published yet
 * the type comes from the value (numbers are "double"), or from `type`, such as "int".
 */
export function useNTValue<T>(key: string, defaultValue?: T, type?: string): [T | undefined, (value: T) => void] {
  const value = useNt4Store((state) => state.topics[key]?.value as T | undefined);
  const setValue = useCallback((newValue: T) => publish(key, newValue, type), [key, type]);
  return [value ?? defaultValue, setValue];
}

/** The names of every topic seen so far. */
export function useNTKeys(): string[] {
  return useNt4Store(useShallow((state) => Object.keys(state.topics)));
}

/** Whether a topic has been seen. */
export function useNTKeyExists(key: string): boolean {
  return useNt4Store((state) => key in state.topics);
}

const TYPE_TOPIC = '/.type';

/**
 * The tables that say they hold a type of WPILib object, in their ".type" topic, such as
 * every "Field2d" or "PIDController". Use it to let the user pick one, or to find one
 * without knowing its name. Without a type, every table that has one.
 */
export function useNTTables(type?: string): string[] {
  return useNt4Store(
    useShallow((state) =>
      Object.entries(state.topics)
        .filter(([key, topic]) => key.endsWith(TYPE_TOPIC) && (type === undefined || topic.value === type))
        .map(([key]) => key.slice(0, -TYPE_TOPIC.length))
        .sort(),
    ),
  );
}
