// Publishing values, for the hooks' setters. These read the store when they're called
// rather than when the hook renders, so a setter never uses a stale topic type.

import { inferType } from '../nt4/inferType.js';
import useNt4Store from '../store/useNt4Store.js';

/** A table's key with a slash in front and none at the end: "/SmartDashboard/Field". */
export function tableKey(key: string): string {
  const trimmed = key.replace(/\/+$/, '');
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/** Publishes a value as the topic's own type or, for a topic nobody has published yet, as `type`. */
export function publish(key: string, value: unknown, type?: string): void {
  const { topics, updateTopic } = useNt4Store.getState();
  updateTopic(key, value, topics[key]?.type || type || inferType(value));
}

/**
 * Publishes a new value for the robot to take. A robust WPILib 2027 tunable holds its
 * value in "<key>/value" and listens for new ones on "<key>/tune". Anything else, such as
 * other tunables and SmartDashboard data, has one topic for both.
 */
export function tune(key: string, value: unknown, type?: string): void {
  const robust = useNt4Store.getState().topics[`${key}/value`];
  if (robust) publish(`${key}/tune`, value, robust.type);
  else publish(key, value, type);
}
