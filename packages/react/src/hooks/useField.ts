import { useCallback, useMemo } from 'react';
import useNt4Store from '../store/useNt4Store.js';
import type { Pose2d } from '../structs.js';
import { publish, tableKey } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { toField3dPose, toFieldPose, toPoses2d, usePoses3d } from './usePoses.js';
import type { Field3dPose, FieldPose } from './usePoses.js';

const ROBOT = 'Robot';

/** Something on a Field2d other than the robot: one pose, or several, such as a path's. */
export interface Field2dObject {
  name: string;
  /** Where it is, as [x, y, degrees] in meters from the blue alliance's corner. */
  poses: readonly FieldPose[];
}

export interface Field2dState {
  /** Whether the robot has published the field. */
  exists: boolean;
  /** Where the robot is, as [x, y, degrees] in meters from the blue alliance's corner. */
  robot?: FieldPose;
  /** Everything else on the field, by name. */
  objects: readonly Field2dObject[];
  /** Moves the robot, such as to set where it starts. Robot code reads it back with getRobotPose. */
  setRobot: (pose: FieldPose) => void;
  /** Moves another object. Robot code reads it back with getObject(name).getPoses(). */
  setObject: (name: string, poses: readonly FieldPose[]) => void;
}

/**
 * A WPILib Field2d, such as "/SmartDashboard/Field" or, in WPILib 2027, "/Telemetry/Field"
 * (for looking at only) or "/Tunables/Field" (which can also be changed).
 *
 * ```tsx
 * const { robot, objects } = useField2d('/SmartDashboard/Field');
 * <Field unit="m" rotationUnit="deg">
 *   {objects.map(({ name, poses }) => <FieldPath key={name} poses={poses} />)}
 *   {robot && <FieldRobot pose={robot} />}
 * </Field>
 * ```
 */
export function useField2d(key: string): Field2dState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);

  const setObject = useCallback(
    (name: string, poses: readonly FieldPose[]) => {
      // 2026 publishes numbers and 2027 structs. A new object goes in the form the robot's is in.
      const published = useNt4Store.getState().topics;
      const type = published[`${table}/${name}`]?.type || published[`${table}/${ROBOT}`]?.type || 'double[]';
      const value = type.startsWith('struct:')
        ? poses.map(([x, y, degrees]): Pose2d => ({ translation: { x, y }, rotation: { value: (degrees * Math.PI) / 180 } }))
        : poses.flat();
      publish(`${table}/${name}`, value, type);
    },
    [table],
  );
  const setRobot = useCallback((pose: FieldPose) => setObject(ROBOT, [pose]), [setObject]);

  return useMemo(() => {
    const objects = Object.entries(topics)
      .filter(([name]) => !name.startsWith('.') && !name.includes('/'))
      .map(([name, value]) => ({ name, poses: toPoses2d(value).map(toFieldPose) }));
    return {
      exists: objects.length > 0,
      robot: objects.find(({ name }) => name === ROBOT)?.poses[0],
      objects: objects.filter(({ name }) => name !== ROBOT).sort((a, b) => a.name.localeCompare(b.name)),
      setRobot,
      setObject,
    };
  }, [topics, setRobot, setObject]);
}

/**
 * The poses in a topic, each as the [x, y, z, qw, qx, qy, qz] that Field3dObject takes.
 * The topic can hold a Pose3d, a Pose2d or an array of either. WPILib has no 3D
 * counterpart of Field2d, so each object on the field is a topic of its own.
 *
 * ```tsx
 * const [robot] = useField3dPoses('/Telemetry/Robot/pose');
 * const gamePieces = useField3dPoses('/Telemetry/Robot/gamePieces');
 * <Field3d>
 *   {robot && <Field3dObject name="KitBot" pose={robot} />}
 *   {gamePieces.map((pose, i) => <Field3dPoseVisualizer key={i} pose={pose} />)}
 * </Field3d>
 * ```
 */
export function useField3dPoses(key: string): readonly Field3dPose[] {
  const poses = usePoses3d(key);
  return useMemo(() => poses.map(toField3dPose), [poses]);
}
