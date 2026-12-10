import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useNt4Store } from '@frc-web-components/robot-react';
import { DEFAULT_GAME, TOPICS } from './topics';

/** A place on the field and which way the robot faces there: meters and degrees, from the blue wall. */
export interface Pose {
  x: number;
  y: number;
  heading: number;
}

export interface Waypoint extends Pose {
  id: number;
}

/** How the field is shown. */
export interface ViewSettings {
  /** Turn the field around, for drivers on the red side. */
  flipped: boolean;
  showGrid: boolean;
  /** The unit lengths are written in. Poses are kept in meters either way. */
  units: 'm' | 'ft';
}

/** What the popover on the field is showing. */
export type Selection = { kind: 'start' } | { kind: 'waypoint'; id: number } | null;

interface PlanState {
  game: string;
  view: ViewSettings;
  start: Pose;
  waypoints: Waypoint[];
  nextId: number;
  selected: Selection;
  /** The route as it was last sent, to tell whether it has changed since. */
  sent: string | null;
  setGame: (game: string) => void;
  setView: (view: Partial<ViewSettings>) => void;
  /** Changes the start pose; `delta` moves it by that much. */
  updateStart: (pose: Partial<Pose>, delta?: boolean) => void;
  /** Adds a waypoint at `index` (the end by default), facing away from the point before it. */
  addWaypoint: (x: number, y: number, index?: number) => void;
  /** Changes a waypoint; `delta` moves it by that much. */
  updateWaypoint: (id: number, pose: Partial<Pose>, delta?: boolean) => void;
  removeWaypoint: (id: number) => void;
  /** Moves a waypoint one place earlier (-1) or later (1) in the route. */
  reorderWaypoint: (id: number, by: -1 | 1) => void;
  clear: () => void;
  select: (selection: Selection) => void;
  /** Publishes the route to NetworkTables. */
  send: () => void;
}

const apply = (pose: Pose, change: Partial<Pose>, delta = false): Pose =>
  delta
    ? { x: pose.x + (change.x ?? 0), y: pose.y + (change.y ?? 0), heading: normalize(pose.heading + (change.heading ?? 0)) }
    : { ...pose, ...change };

/** An angle in degrees, between -180 and 180. */
export const normalize = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** The heading from one point toward another, in degrees. */
export const headingFrom = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

/** The route as NetworkTables values: the start pose, and the waypoints one after another. */
export function routeValues(start: Pose, waypoints: readonly Pose[]) {
  return {
    start: [start.x, start.y, start.heading],
    waypoints: waypoints.flatMap((w) => [w.x, w.y, w.heading]),
  };
}

/**
 * The route being planned. It's kept in localStorage, so it's still there when the
 * page is opened again.
 */
export const usePlan = create<PlanState>()(
  persist(
    (set, get) => ({
      game: DEFAULT_GAME,
      view: { flipped: false, showGrid: false, units: 'm' },
      start: { x: 2, y: 4, heading: 0 },
      waypoints: [],
      nextId: 1,
      selected: null,
      sent: null,

      setGame: (game) => set({ game }),
      setView: (view) => set((s) => ({ view: { ...s.view, ...view } })),
      updateStart: (pose, delta) => set((s) => ({ start: apply(s.start, pose, delta) })),
      addWaypoint: (x, y, index) =>
        set((s) => {
          const at = index ?? s.waypoints.length;
          const before = at === 0 ? s.start : s.waypoints[at - 1];
          const waypoint = { id: s.nextId, x, y, heading: Math.round(headingFrom(before, { x, y })) };
          return { waypoints: [...s.waypoints.slice(0, at), waypoint, ...s.waypoints.slice(at)], nextId: s.nextId + 1 };
        }),
      updateWaypoint: (id, pose, delta) =>
        set((s) => ({ waypoints: s.waypoints.map((w) => (w.id === id ? { ...w, ...apply(w, pose, delta) } : w)) })),
      removeWaypoint: (id) =>
        set((s) => ({
          waypoints: s.waypoints.filter((w) => w.id !== id),
          selected: s.selected?.kind === 'waypoint' && s.selected.id === id ? null : s.selected,
        })),
      reorderWaypoint: (id, by) =>
        set((s) => {
          const i = s.waypoints.findIndex((w) => w.id === id);
          const j = i + by;
          if (i < 0 || j < 0 || j >= s.waypoints.length) return {};
          const waypoints = [...s.waypoints];
          [waypoints[i], waypoints[j]] = [waypoints[j], waypoints[i]];
          return { waypoints };
        }),
      clear: () => set({ waypoints: [], selected: null }),
      select: (selected) => set({ selected }),
      send: () => {
        const { start, waypoints } = get();
        const values = routeValues(start, waypoints);
        // New topics need their type; double[] is what Field2d and getDoubleArray use.
        const { updateTopic } = useNt4Store.getState();
        updateTopic(TOPICS.startPose, values.start, 'double[]');
        updateTopic(TOPICS.waypoints, values.waypoints, 'double[]');
        set({ sent: JSON.stringify(values) });
      },
    }),
    {
      name: 'field-planner',
      partialize: ({ game, view, start, waypoints, nextId }) => ({ game, view, start, waypoints, nextId }),
    },
  ),
);

/** Whether the route has changed since it was last sent. */
export const useUnsent = () => usePlan((s) => s.sent !== JSON.stringify(routeValues(s.start, s.waypoints)));

/** A length in meters, written in the chosen unit. */
export function formatLength(meters: number, units: ViewSettings['units']): string {
  return units === 'ft' ? `${(meters / 0.3048).toFixed(1)} ft` : `${meters.toFixed(2)} m`;
}

/** A pose, written in the chosen unit. */
export function formatPose(pose: Pose, units: ViewSettings['units']): string {
  return `${formatLength(pose.x, units)}, ${formatLength(pose.y, units)}, ${Math.round(pose.heading)}°`;
}
