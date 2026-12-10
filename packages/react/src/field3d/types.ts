/** A rotation about one axis. A list of them applies in order. */
export interface Rotation {
  axis: 'x' | 'y' | 'z';
  degrees: number;
}

/** Meters: x, y, z. */
export type Translation3d = [number, number, number];
/** A quaternion: w, x, y, z. */
export type Rotation3d = [number, number, number, number];

export interface Pose3d {
  translation: Translation3d;
  rotation: Rotation3d;
}

/** A field model and how to place it. */
export interface Field3dConfig {
  /** The name the Field3d component's `game` prop picks it by. */
  game: string;
  /** The model's .glb file, relative to `assetPathPrefix`. */
  src: string;
  /** Rotations that turn the model to WPILib's axes. */
  rotations: Rotation[];
  /** The field's length and width, in `unit`. */
  size: [number, number];
  unit: string;
}

/** A robot or other object model and how to place it. */
export interface ObjectConfig {
  /** The name Field3dObject's `name` prop picks it by. */
  name: string;
  /** The model's .glb file, relative to `assetPathPrefix`. */
  src: string;
  /** Rotations that turn the model to face forward along WPILib's X axis. */
  rotations: Rotation[];
  /** Moves the model so its origin is the robot's center, in meters. */
  position: [number, number, number];
  /** More models drawn with this one. */
  components?: {
    name: string;
    src: string;
    rotations: Rotation[];
    position: [number, number, number];
  }[];
}

/** A URDF robot description and how to place it. */
export interface UrdfConfig {
  /** The name the `name` prop of Field3dUrdf and Urdf picks it by. */
  name: string;
  /** The URDF XML. Used when there's no `src`. */
  content?: string;
  /** The .urdf file, relative to `assetPathPrefix`. Meshes are loaded relative to it. */
  src?: string;
  rotations: Rotation[];
  position: [number, number, number];
}
