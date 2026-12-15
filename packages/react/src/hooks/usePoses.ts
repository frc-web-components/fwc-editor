// Reading poses however the robot publishes them: as Pose2d or Pose3d structs, as arrays
// of those, or as plain numbers.

import { useMemo } from 'react';
import type { Pose2d, Pose3d, Quaternion } from '../structs.js';
import { useNTValue } from './useNetworkTables.js';
import { isRecord } from './values.js';

const RADIANS = Math.PI / 180;

function isNumbers(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'number');
}

/** Pose2d, and Transform2d, which has the same fields. */
function isPose2d(value: unknown): value is Pose2d {
  return isRecord(value) && isRecord(value.translation) && isRecord(value.rotation) && typeof value.rotation.value === 'number';
}

/** Pose3d, and Transform3d, which has the same fields. */
function isPose3d(value: unknown): value is Pose3d {
  return isRecord(value) && isRecord(value.translation) && isRecord(value.rotation) && isRecord(value.rotation.q);
}

function chunk(values: readonly number[], size: number): number[][] {
  const chunks: number[][] = [];
  for (let i = 0; i + size <= values.length; i += size) chunks.push(values.slice(i, i + size));
  return chunks;
}

/** The heading of a 3D rotation, in radians. */
function yaw({ w, x, y, z }: Quaternion): number {
  return Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
}

function flatten(pose: Pose3d): Pose2d {
  return { translation: { x: pose.translation.x, y: pose.translation.y }, rotation: { value: yaw(pose.rotation.q) } };
}

function raise(pose: Pose2d): Pose3d {
  const half = pose.rotation.value / 2;
  return {
    translation: { x: pose.translation.x, y: pose.translation.y, z: 0 },
    rotation: { q: { w: Math.cos(half), x: 0, y: 0, z: Math.sin(half) } },
  };
}

/** Poses from [x, y, degrees], one after another, as a WPILib 2026 Field2d publishes them. */
function fromTriples(values: readonly number[]): Pose2d[] {
  return chunk(values, 3).map(([x, y, degrees]) => ({ translation: { x, y }, rotation: { value: degrees * RADIANS } }));
}

/** Whether numbers are [x, y, z, qw, qx, qy, qz], one after another, rather than [x, y, degrees]. */
function areSevens(values: readonly number[]): boolean {
  // 21 numbers could be either, but only a rotation's quaternion always has a length of 1.
  return (
    values.length > 0 &&
    values.length % 7 === 0 &&
    chunk(values, 7).every(([, , , w, x, y, z]) => Math.abs(Math.hypot(w, x, y, z) - 1) < 1e-3)
  );
}

function fromSevens(values: readonly number[]): Pose3d[] {
  return chunk(values, 7).map(([tx, ty, tz, w, x, y, z]) => ({
    translation: { x: tx, y: ty, z: tz },
    rotation: { q: { w, x, y, z } },
  }));
}

/** A topic's value as a list: itself if it's one, and otherwise a list of it alone. */
function items(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  // A trajectory's samples each have their pose in a field.
  return (Array.isArray(value) ? value : [value]).map((item) => (isRecord(item) && isRecord(item.pose) ? item.pose : item));
}

/**
 * A topic's value as 2D poses. It can be a Pose2d, a Pose3d (its height and tilt are
 * dropped), an array of either, a trajectory's samples, or numbers: [x, y, degrees] or
 * [x, y, z, qw, qx, qy, qz], one pose after another. Anything else gives no poses.
 */
export function toPoses2d(value: unknown): Pose2d[] {
  if (isNumbers(value)) return areSevens(value) ? fromSevens(value).map(flatten) : fromTriples(value);
  return items(value).flatMap((item) => (isPose2d(item) ? [item] : isPose3d(item) ? [flatten(item)] : []));
}

/** A topic's value as 3D poses, from everything toPoses2d reads. 2D poses are on the floor. */
export function toPoses3d(value: unknown): Pose3d[] {
  if (isNumbers(value)) return areSevens(value) ? fromSevens(value) : fromTriples(value).map(raise);
  return items(value).flatMap((item) => (isPose3d(item) ? [item] : isPose2d(item) ? [raise(item)] : []));
}

/** A pose as [x, y, degrees], which FieldRobot and FieldPath take. */
export type FieldPose = [x: number, y: number, degrees: number];

/** A 2D pose as [x, y, degrees], which FieldRobot and FieldPath take. */
export function toFieldPose({ translation, rotation }: Pose2d): FieldPose {
  return [translation.x, translation.y, rotation.value / RADIANS];
}

/** A pose as [x, y, z, qw, qx, qy, qz], which Field3dObject takes. */
export type Field3dPose = [x: number, y: number, z: number, qw: number, qx: number, qy: number, qz: number];

/** A 3D pose as [x, y, z, qw, qx, qy, qz], which Field3dObject takes. */
export function toField3dPose({ translation: t, rotation: { q } }: Pose3d): Field3dPose {
  return [t.x, t.y, t.z, q.w, q.x, q.y, q.z];
}

/** The 2D poses in a topic, from any of the forms toPoses2d reads. Meters and radians. */
export function usePoses2d(key: string): readonly Pose2d[] {
  const [value] = useNTValue<unknown>(key);
  return useMemo(() => toPoses2d(value), [value]);
}

/** The first 2D pose in a topic, such as where the robot is. Meters and radians. */
export function usePose2d(key: string): Pose2d | undefined {
  return usePoses2d(key)[0];
}

/** The 3D poses in a topic, from any of the forms toPoses2d reads. Meters. */
export function usePoses3d(key: string): readonly Pose3d[] {
  const [value] = useNTValue<unknown>(key);
  return useMemo(() => toPoses3d(value), [value]);
}

/** The first 3D pose in a topic, such as where a game piece or the end of an arm is. Meters. */
export function usePose3d(key: string): Pose3d | undefined {
  return usePoses3d(key)[0];
}
