import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import {
  WPILibWSClient,
  type AnyWPILibWSDeviceType,
  type PayloadOf,
  type WPILibWSMessage,
} from '@frc-web-components/wpilib-ws';

/** A device's last known state: every field received or sent so far, merged. */
export type WpilibWsDeviceState = Record<string, unknown>;

/** Where to connect. Fields left out keep their current value. */
export interface WpilibWsConnectOptions {
  /** Default "localhost". */
  hostname?: string;
  /** Default 3300. */
  port?: number;
  /** Default "/wpilibws". */
  uri?: string;
}

/** The WPILib WebSocket store: the connection and the state of every device it has seen. */
export interface WpilibWsState {
  /** The client underneath, for anything the store doesn't cover. */
  client: WPILibWSClient;

  /** Whether the connection is open. */
  isConnected: boolean;
  /** Whether connect() was called and disconnect() hasn't been since. The client retries until it connects. */
  isStarted: boolean;
  hostname: string;
  port: number;

  /**
   * Device type -> device -> state. Messages carry only the fields that changed,
   * so each device's state is all of them merged. Sent messages are merged too,
   * so inputs such as `'>enabled'` read back what was sent. Cleared each time
   * a connection opens, since the server then sends the current state.
   */
  devices: Record<string, Record<string, WpilibWsDeviceState>>;

  /** Connects (and keeps retrying) to the simulator, or reconnects to a new address. */
  connect: (options?: WpilibWsConnectOptions) => void;
  /** Closes the connection and stops retrying. */
  disconnect: () => void;
  /**
   * Sends fields of a device to the robot program. `device` is a channel number, a
   * device string such as "ADXRS450[0]", or "" for DriverStation and RoboRIO.
   * Returns false, sending nothing, when not connected.
   */
  update: <T extends AnyWPILibWSDeviceType>(type: T, device: string | number, payload: PayloadOf<T>) => boolean;
}

// The simulator sends many messages a second (every PWM, encoder, ... each robot
// loop), so they are merged and written to the store at most once a frame.
const FLUSH_INTERVAL_MS = 16;

const useWpilibWsStore = create<WpilibWsState>()(
  immer((set, get) => {
    // Not started here: the simulator's server talks to one client at a time, so
    // the app decides when to connect.
    const client = new WPILibWSClient({ hostname: 'localhost', port: 3300 });

    let pending: WPILibWSMessage[] = [];
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const cancelFlush = () => {
      if (flushTimer !== null) clearTimeout(flushTimer);
      flushTimer = null;
    };

    const flush = () => {
      cancelFlush();
      const messages = pending;
      pending = [];
      if (messages.length === 0) return;
      set((state) => {
        for (const { type, device, data } of messages) {
          const byDevice = (state.devices[type] ??= {});
          Object.assign((byDevice[device] ??= {}), data);
        }
      });
    };

    const queue = (msg: WPILibWSMessage) => {
      pending.push(msg);
      flushTimer ??= setTimeout(flush, FLUSH_INTERVAL_MS);
    };

    client.on('message', queue);
    // What the page sends is written right away (after anything still queued, to
    // keep the order), so inputs bound to the store, such as a slider moved with
    // the arrow keys, never step from a value a frame old. The store freezes what
    // it holds, so keep a copy: the caller may reuse and change theirs (a
    // joystick's axes array, say).
    client.on('sentMessage', (msg) => {
      queue({ ...msg, data: structuredClone(msg.data) });
      flush();
    });

    client.on('openConnection', () => {
      cancelFlush();
      pending = [];
      set((state) => {
        state.isConnected = true;
        state.devices = {};
      });
    });

    client.on('closeConnection', () => {
      // Keep what arrived before the close; the devices stay as last seen.
      flush();
      set((state) => {
        state.isConnected = false;
      });
    });

    return {
      client,
      isConnected: false,
      isStarted: false,
      hostname: 'localhost',
      port: 3300,
      devices: {},

      connect: (options = {}) => {
        const { hostname = get().hostname, port = get().port, uri } = options;
        client.configure({ hostname, port, ...(uri !== undefined && { uri }) });
        client.start();
        set((state) => {
          state.hostname = hostname;
          state.port = port;
          state.isStarted = true;
        });
      },

      disconnect: () => {
        client.stop();
        set((state) => {
          state.isStarted = false;
          state.isConnected = false;
        });
      },

      update: (type, device, payload) => client.update(type, device, payload),
    };
  }),
);

export default useWpilibWsStore;
