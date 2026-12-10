import { Group, HemisphereLight, Mesh, MeshStandardMaterial, PointLight, Quaternion, Vector3 } from 'three';
import type { Object3D, Scene } from 'three';
import type { Pose3d, Rotation, Rotation3d, Translation3d } from './types.js';

// https://github.com/Mechanical-Advantage/AdvantageScope/blob/main/src/shared/visualizers/ThreeDimensionVisualizer.ts
export function getQuaternionFromRotSeq(rotations: readonly Rotation[]): Quaternion {
  const quaternion = new Quaternion();
  for (const rotation of rotations) {
    const axis = new Vector3(rotation.axis === 'x' ? 1 : 0, rotation.axis === 'y' ? 1 : 0, rotation.axis === 'z' ? 1 : 0);
    quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, (rotation.degrees * Math.PI) / 180));
  }
  return quaternion;
}

export function getRotation3dFromRotSeq(rotations: readonly Rotation[]): Rotation3d {
  const { x, y, z, w } = getQuaternionFromRotSeq(rotations);
  return [w, x, y, z];
}

export function rotation3dToQuaternion([w, x, y, z]: Rotation3d): Quaternion {
  return new Quaternion(x, y, z, w);
}

export function getZeroPose3d(): Pose3d {
  return { translation: [0, 0, 0], rotation: [1, 0, 0, 0] };
}

/**
 * A pose from a list of numbers. Angles are in degrees.
 *
 * - [x, y, yaw]
 * - [x, y, z, yaw]
 * - [x, y, z, roll, pitch, yaw]
 * - [x, y, z, qw, qx, qy, qz]
 */
export function getPose3d(pose: readonly number[]): Pose3d {
  if (pose.length === 3) {
    const [x, y, yaw] = pose;
    return { translation: [x, y, 0], rotation: getRotation3dFromRotSeq([{ axis: 'z', degrees: yaw }]) };
  }
  if (pose.length === 4) {
    const [x, y, z, yaw] = pose;
    return { translation: [x, y, z], rotation: getRotation3dFromRotSeq([{ axis: 'z', degrees: yaw }]) };
  }
  if (pose.length === 6) {
    const [x, y, z, roll, pitch, yaw] = pose;
    return {
      translation: [x, y, z],
      rotation: getRotation3dFromRotSeq([
        { axis: 'x', degrees: roll },
        { axis: 'y', degrees: pitch },
        { axis: 'z', degrees: yaw },
      ]),
    };
  }
  if (pose.length === 7) {
    return { translation: pose.slice(0, 3) as Translation3d, rotation: pose.slice(3, 7) as Rotation3d };
  }
  return getZeroPose3d();
}

export function updatePose(object: Object3D, pose: Pose3d): void {
  const [x, y, z] = pose.translation;
  object.position.set(x, y, z);
  object.rotation.setFromQuaternion(rotation3dToQuaternion(pose.rotation));
}

/** Makes models matte, as they're lit evenly rather than realistically. */
export function adjustMaterials(group: Object3D): void {
  group.traverse((node) => {
    const mesh = node as Mesh;
    if (mesh.isMesh && mesh.material instanceof MeshStandardMaterial) {
      mesh.material.metalness = 0;
      mesh.material.roughness = 1;
    }
  });
}

export function addLights(scene: Scene): void {
  // three.js now uses physical light units; π keeps the brightness of the old units.
  const light = new PointLight(0xffffff, 0.2 * Math.PI);
  light.position.set(0, 10, 0);
  scene.add(light);
  scene.add(new HemisphereLight(0xffffff, 0x444444, Math.PI));
}

export const joinPaths = (start: string, end: string) => `${start.replace(/\/$/, '')}/${end.replace(/^\//, '')}`;

export function getDirname(path: string): string {
  const index = path.lastIndexOf('/');
  return index < 0 ? '' : path.substring(0, index);
}

/** A group with a model placed in it by the config's rotations and position. */
export function placedGroup(rotations: readonly Rotation[], position: readonly [number, number, number]): Group {
  const group = new Group();
  group.rotation.setFromQuaternion(getQuaternionFromRotSeq(rotations));
  group.position.set(...position);
  return group;
}
