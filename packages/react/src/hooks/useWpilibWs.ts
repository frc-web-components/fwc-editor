import { useCallback } from 'react';
import type { AnyWPILibWSDeviceType, PayloadOf } from '@frc-web-components/wpilib-ws';
import useWpilibWsStore from '../store/useWpilibWsStore.js';

const NO_DEVICES: Record<string, never> = Object.freeze({});

/** The WPILib WebSocket connection: its status, address, and connect and disconnect. */
export function useWpilibWsConnection() {
  const isConnected = useWpilibWsStore((s) => s.isConnected);
  const isStarted = useWpilibWsStore((s) => s.isStarted);
  const hostname = useWpilibWsStore((s) => s.hostname);
  const port = useWpilibWsStore((s) => s.port);
  const connect = useWpilibWsStore((s) => s.connect);
  const disconnect = useWpilibWsStore((s) => s.disconnect);
  return { isConnected, isStarted, hostname, port, connect, disconnect };
}

/**
 * A device's state and a function that sends fields of it to the robot program.
 * `device` is a channel number, a device string such as "ADXRS450[0]", or left
 * out for DriverStation and RoboRIO.
 *
 * ```tsx
 * const [pwm] = useWpilibWsDevice('PWM', 0);
 * const [ds, setDs] = useWpilibWsDevice('DriverStation');
 * setDs({ '>enabled': true, '>new_data': true });
 * ```
 */
export function useWpilibWsDevice<T extends AnyWPILibWSDeviceType>(
  type: T,
  device: string | number = '',
): [PayloadOf<T> | undefined, (payload: PayloadOf<T>) => boolean] {
  const id = String(device);
  const state = useWpilibWsStore((s) => s.devices[type]?.[id]) as PayloadOf<T> | undefined;
  const update = useWpilibWsStore((s) => s.update);
  const send = useCallback((payload: PayloadOf<T>) => update(type, id, payload), [update, type, id]);
  return [state, send];
}

/**
 * One field of a device and a function that sends a new value for it. Re-renders
 * only when that field changes.
 *
 * ```tsx
 * const [speed] = useWpilibWsValue('PWM', 0, '<speed');
 * const [pressed, setPressed] = useWpilibWsValue('DIO', 2, '<>value');
 * ```
 */
export function useWpilibWsValue<T extends AnyWPILibWSDeviceType, K extends keyof PayloadOf<T> & string>(
  type: T,
  device: string | number,
  field: K,
): [PayloadOf<T>[K] | undefined, (value: PayloadOf<T>[K]) => boolean] {
  const id = String(device);
  const value = useWpilibWsStore((s) => s.devices[type]?.[id]?.[field]) as PayloadOf<T>[K] | undefined;
  const update = useWpilibWsStore((s) => s.update);
  const send = useCallback(
    (newValue: PayloadOf<T>[K]) => update(type, id, { [field]: newValue } as PayloadOf<T>),
    [update, type, id, field],
  );
  return [value, send];
}

/** Every device of a type seen so far, by device. */
export function useWpilibWsDevices<T extends AnyWPILibWSDeviceType>(type: T): Record<string, PayloadOf<T>> {
  return useWpilibWsStore((s) => s.devices[type] ?? NO_DEVICES) as Record<string, PayloadOf<T>>;
}
