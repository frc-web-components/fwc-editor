import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { inferType } from '../nt4/inferType.js';
import { NT4Provider } from '../nt4/NT4Provider.js';

/** A topic's latest value and NT4 type. */
export interface TopicState {
  value: unknown;
  type: string;
  timestamp?: number;
}

/** The NetworkTables store: the NT4 connection and every topic it has seen. */
export interface Nt4State {
  // NT4Provider instance
  provider: NT4Provider;

  // Connection state
  isConnected: boolean;
  address: string;
  /** Whether the topics are mock data, from useNt4Store.mock(), rather than a robot's. */
  isMock: boolean;

  // Topics state - maps topic name to its current state
  topics: Record<string, TopicState>;

  // Actions
  connect: (address: string) => void;
  disconnect: () => void;
  updateTopic: (key: string, value: unknown, type: string) => void;
}

/**
 * Topics for useNt4Store.mock(), by key. Each is a value, whose type is worked out from it
 * (numbers are "double"), or a `{ type, value }` for any other type, such as
 * `{ type: 'int', value: 2 }` or `{ type: 'struct:Pose2d', value: { ... } }`.
 */
export type MockTopics = Record<string, unknown>;

/** The robot that useNt4Store.mock() stands in for: changes its topics, and reads what components publish. */
export interface MockRobot {
  /** A topic's value, such as one a component has just published. */
  get<T>(key: string): T | undefined;
  /** Publishes a value. A topic keeps the type it has; a new one's comes from `type` or the value. */
  set(key: string, value: unknown, type?: string): void;
  /** Publishes several topics at once. */
  set(topics: MockTopics): void;
  /**
   * Removes the mock data, and connects to the robot again if the store was connected, or
   * has been asked to connect since. Nothing happens if another mock has replaced this one.
   */
  stop(): void;
}

/** The address the store has while it's mocked, as in "Connected to mock data". */
const MOCK_ADDRESS = 'mock data';

/** The robot the store is connected to or, while it's mocked, will be once that stops. */
let robotAddress: string | undefined = 'localhost';
/** The mock in use. */
let currentMock: MockRobot | undefined;

// Create the vanilla store
const store = create<Nt4State>()(
  immer((set, get) => {
    // Create NT4Provider instance
    const provider = new NT4Provider();

    // Listen for connection status changes
    provider.on('connectionStatusChanged', (connected: boolean, _label: string) => {
      if (get().isMock) return;
      set((state) => {
        state.isConnected = connected;
      });
    });

    // Listen for topic updates
    provider.on('sourcesChanged', (sources: Array<{ key: string; value: unknown; type: string }>) => {
      // Values that were on their way when the mock started.
      if (get().isMock) return;
      set((state) => {
        sources.forEach(({ key, value, type }) => {
          state.topics[key] = {
            value,
            type,
            timestamp: Date.now(),
          };
        });
      });
    });

    return {
      provider,
      isConnected: false,
      address: 'localhost',
      isMock: false,
      topics: {},

      // Connect to a NetworkTables server
      connect: (address: string) => {
        robotAddress = address;
        if (get().isMock) {
          set({ isConnected: true });
          return;
        }
        get().provider.connect(address);
        set((state) => {
          state.address = address;
        });
      },

      // Disconnect from the server
      disconnect: () => {
        robotAddress = undefined;
        get().provider.disconnect();
        set((state) => {
          state.isConnected = false;
        });
      },
      updateTopic: (key: string, value: unknown, type: string) => {
        if (currentMock) currentMock.set({ [key]: { type, value } });
        else get().provider.componentUpdate(key, value, type);
      },
    };
  })
);

function isTopic(topic: unknown): topic is { type: string; value: unknown } {
  return typeof topic === 'object' && topic !== null && 'value' in topic && 'type' in topic && typeof topic.type === 'string';
}

/** The topics' new states. Each gets a copy of its value, as it would over a network. */
function toTopics(changes: MockTopics, published: Record<string, TopicState>): Record<string, TopicState> {
  const copy = (value: unknown) => (typeof value === 'object' && value !== null ? structuredClone(value) : value);
  return Object.fromEntries(
    Object.entries(changes).map(([key, topic]) => [
      key,
      {
        ...(isTopic(topic)
          ? { value: copy(topic.value), type: topic.type }
          : { value: copy(topic), type: published[key]?.type ?? inferType(topic) }),
        timestamp: Date.now(),
      },
    ]),
  );
}

/**
 * Fills the store with mock data in place of a robot's, for trying components without one.
 * Every hook reads it as if a robot had published it, and what components publish changes
 * it rather than being sent anywhere. Until the mock is stopped, the store doesn't connect
 * to a robot, even when asked to.
 *
 * ```ts
 * useNt4Store.mock({
 *   '/SmartDashboard/Speed': 3.2,
 *   '/SmartDashboard/Level': { type: 'int', value: 2 },
 * });
 * ```
 *
 * It returns the mock robot, which can change the topics over time:
 *
 * ```tsx
 * useEffect(() => {
 *   const robot = useNt4Store.mock({ '/SmartDashboard/Angle': 0 });
 *   const timer = setInterval(() => robot.set('/SmartDashboard/Angle', (robot.get<number>('/SmartDashboard/Angle') ?? 0) + 1), 20);
 *   return () => {
 *     clearInterval(timer);
 *     robot.stop();
 *   };
 * }, []);
 * ```
 */
function mock(topics: MockTopics = {}): MockRobot {
  const robot: MockRobot = {
    get: <T>(key: string) => (currentMock === robot ? (store.getState().topics[key]?.value as T | undefined) : undefined),
    set: (keyOrTopics: string | MockTopics, value?: unknown, type?: string) => {
      if (currentMock !== robot) return;
      const published = store.getState().topics;
      const changes =
        typeof keyOrTopics === 'string'
          ? { [keyOrTopics]: { value, type: published[keyOrTopics]?.type ?? type ?? inferType(value) } }
          : keyOrTopics;
      store.setState({ topics: { ...published, ...toTopics(changes, published) } });
    },
    stop: () => {
      if (currentMock !== robot) return;
      currentMock = undefined;
      store.setState({ isMock: false, isConnected: false, address: robotAddress ?? 'localhost', topics: {} });
      if (robotAddress !== undefined) store.getState().connect(robotAddress);
    },
  };
  currentMock = robot;
  store.setState({ isMock: true, isConnected: true, address: MOCK_ADDRESS, topics: toTopics(topics, {}) });
  store.getState().provider.disconnect();
  return robot;
}

/** The NetworkTables store, as a hook. `useNt4Store.mock()` fills it with mock data in place of a robot's. */
const useNt4Store = Object.assign(store, { mock });

export default useNt4Store;
