import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowHelper,
  BoxGeometry,
  Color,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  LoadingManager,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';
import URDFLoader from 'urdf-loader';
import type { URDFRobot } from 'urdf-loader';
import { convertUnit } from '../components/field/units.js';
import { cx, num, useStyles } from '../components/util.js';
import type { StyleProps } from '../components/util.js';
import { field3dConfigs as defaultFieldConfigs, objectConfigs as defaultObjectConfigs } from './configs.js';
import { urdfConfigs as defaultUrdfConfigs } from './urdfConfigs.js';
import type { Field3dConfig, ObjectConfig, Pose3d, Rotation3d, UrdfConfig } from './types.js';
import {
  addLights,
  adjustMaterials,
  getDirname,
  getPose3d,
  getQuaternionFromRotSeq,
  getRotation3dFromRotSeq,
  getZeroPose3d,
  joinPaths,
  placedGroup,
  rotation3dToQuaternion,
  updatePose,
} from './utils.js';

const css = `
.fwc-field3d {
  position: relative;
  display: block;
  width: 700px;
  height: 400px;
}
.fwc-field3d > canvas {
  display: block;
  width: 100%;
  height: 100%;
}
`;

/** A scene drawn on a canvas every frame, with a camera the mouse orbits. */
interface Viewer {
  scene: Scene;
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  vrButton: HTMLElement;
  /** When false, the mouse doesn't move the camera. */
  orbit: { current: boolean };
  dispose: () => void;
}

type SetupCamera = (camera: PerspectiveCamera, controls: OrbitControls) => void;

function createViewer(canvas: HTMLCanvasElement, container: HTMLElement, setupCamera: SetupCamera): Viewer {
  const scene = new Scene();
  const renderer = new WebGLRenderer({ antialias: true, canvas });
  renderer.setPixelRatio(window.devicePixelRatio);
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.maxDistance = 30;
  setupCamera(camera, controls);
  controls.update();
  addLights(scene);
  const orbit = { current: true };

  const resize = () => {
    const { width, height } = container.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);

  renderer.setAnimationLoop(() => {
    renderer.render(scene, camera);
    if (orbit.current) controls.update();
  });

  const vrButton = VRButton.createButton(renderer);

  return {
    scene,
    renderer,
    camera,
    controls,
    vrButton,
    orbit,
    dispose: () => {
      observer.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      vrButton.remove();
      renderer.dispose();
    },
  };
}

/** Creates a viewer for the component's canvas, and disposes of it on unmount. */
function useViewer(setupCamera: SetupCamera) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return undefined;
    const created = createViewer(canvasRef.current, containerRef.current, setupCamera);
    setViewer(created);
    return () => {
      created.dispose();
      setViewer(null);
    };
    // The camera is set up once, when the viewer is created.
  }, []);

  return { containerRef, canvasRef, viewer };
}

function useViewerOptions(viewer: Viewer | null, backgroundColor: string, enableVR: boolean, containerRef: { current: HTMLElement | null }) {
  useEffect(() => {
    if (viewer) viewer.scene.background = new Color(backgroundColor);
  }, [viewer, backgroundColor]);

  useEffect(() => {
    const container = containerRef.current;
    if (!viewer || !container) return undefined;
    viewer.renderer.xr.enabled = enableVR;
    if (!enableVR) return undefined;
    container.appendChild(viewer.vrButton);
    return () => viewer.vrButton.remove();
  }, [viewer, enableVR, containerRef]);
}

/** Loads a URDF robot from its config. */
function loadUrdf(config: UrdfConfig, assetPathPrefix: string): Promise<URDFRobot> {
  const loader = new URDFLoader(new LoadingManager());
  // The equivalent of a ROS package:// directory.
  loader.packages = { '': joinPaths(assetPathPrefix, getDirname(config.src ?? '')) };
  if (!config.src) return Promise.resolve(loader.parse(config.content ?? ''));
  return loader.loadAsync(joinPaths(assetPathPrefix, config.src));
}

interface Field3dContextValue {
  /** Objects in this group are in field coordinates: meters from the origin alliance's corner, Z up. */
  fieldGroup: Group;
  assetPathPrefix: string;
  objectConfigs: readonly ObjectConfig[];
  urdfConfigs: readonly UrdfConfig[];
}

const Field3dContext = createContext<Field3dContextValue | null>(null);

/**
 * Adds a group to the field of the Field3d this component is inside of, for as long
 * as the component is mounted. Use it to put your own three.js objects on the field;
 * the group is in field coordinates, in meters with Z up.
 */
export function useField3dGroup(): Group | null {
  const context = useContext(Field3dContext);
  const [group, setGroup] = useState<Group | null>(null);
  const fieldGroup = context?.fieldGroup;
  useEffect(() => {
    if (!fieldGroup) return undefined;
    const created = new Group();
    fieldGroup.add(created);
    setGroup(created);
    return () => {
      fieldGroup.remove(created);
      setGroup(null);
    };
  }, [fieldGroup]);
  return group;
}

// Turns three.js's Y-up axes into WPILib's Z-up ones.
const WPILIB_ROTATION = getQuaternionFromRotSeq([
  { axis: 'x', degrees: -90 },
  { axis: 'y', degrees: 180 },
]);

export interface Field3dProps extends StyleProps {
  /** The field to show, by its game's name. */
  game?: string;
  /** Which alliance's corner the field coordinates start from. */
  origin?: 'red' | 'blue';
  /** The color behind the field. */
  backgroundColor?: string;
  /** Show the button to view the field in VR. WebXR needs HTTPS. */
  enableVR?: boolean;
  /** Where the models are served from. Defaults to the page's folder, so the built-in models are loaded from ./3d-models/. */
  assetPathPrefix?: string;
  /** With `fixedCamera`, the camera's pose on the field. See Field3dPoseVisualizer for the formats. */
  cameraPose?: readonly number[];
  /** Hold the camera at `cameraPose` instead of letting the mouse move it. */
  fixedCamera?: boolean;
  /** The fields to pick from by `game`. */
  fieldConfigs?: readonly Field3dConfig[];
  /** The robot models Field3dObject picks from. */
  objectConfigs?: readonly ObjectConfig[];
  /** The URDF robots Field3dUrdf picks from. */
  urdfConfigs?: readonly UrdfConfig[];
  /** Objects on the field: Field3dObject, Field3dUrdf, Field3dPoseVisualizer and components that use useField3dGroup. */
  children?: ReactNode;
}

/** A 3D field model with robots on it. Drag to orbit the camera. */
export function Field3d({
  game,
  origin = 'red',
  backgroundColor = 'black',
  enableVR = false,
  assetPathPrefix = '.',
  cameraPose,
  fixedCamera = false,
  fieldConfigs = defaultFieldConfigs,
  objectConfigs = defaultObjectConfigs,
  urdfConfigs = defaultUrdfConfigs,
  children,
  className,
  style,
}: Field3dProps) {
  useStyles('field3d', css);
  const { containerRef, canvasRef, viewer } = useViewer((camera, controls) => {
    camera.position.set(0, 6, -12);
    controls.target.set(0, 0.5, 0);
  });
  const config = fieldConfigs.find((c) => c.game === game) ?? fieldConfigs[0] ?? defaultFieldConfigs[0];

  // WPILib axes, then field coordinates within them.
  const groups = useMemo(() => {
    if (!viewer) return null;
    const wpilib = new Group();
    wpilib.rotation.setFromQuaternion(WPILIB_ROTATION);
    const field = new Group();
    const cameraPoseObject = new Object3D();
    wpilib.add(field);
    field.add(cameraPoseObject);
    viewer.scene.add(wpilib);
    return { wpilib, field, cameraPoseObject };
  }, [viewer]);

  useViewerOptions(viewer, backgroundColor, enableVR, containerRef);

  // The field model.
  useEffect(() => {
    if (!groups) return undefined;
    let model: Object3D | undefined;
    let cancelled = false;
    new GLTFLoader().load(joinPaths(assetPathPrefix, config.src), (gltf) => {
      if (cancelled) return;
      model = gltf.scene;
      adjustMaterials(model);
      model.rotation.setFromQuaternion(getQuaternionFromRotSeq(config.rotations));
      groups.wpilib.add(model);
    });
    return () => {
      cancelled = true;
      if (model) groups.wpilib.remove(model);
    };
  }, [groups, assetPathPrefix, config]);

  // Put the origin in the chosen alliance's corner.
  useEffect(() => {
    if (!groups) return;
    const isBlue = origin !== 'red';
    const sign = isBlue ? -1 : 1;
    groups.field.setRotationFromAxisAngle(new Vector3(0, 0, 1), isBlue ? 0 : Math.PI);
    groups.field.position.set(
      convertUnit(config.size[0] / 2, config.unit, 'm') * sign,
      convertUnit(config.size[1] / 2, config.unit, 'm') * sign,
      0,
    );
  }, [groups, origin, config]);

  const cameraPoseKey = cameraPose?.join(',');
  useEffect(() => {
    if (!viewer || !groups) return;
    viewer.orbit.current = !fixedCamera;
    viewer.controls.enabled = !fixedCamera;
    if (!fixedCamera) return;
    updatePose(groups.cameraPoseObject, cameraPose ? getPose3d(cameraPose.map((n) => num(n))) : getZeroPose3d());
    const position = new Vector3();
    groups.cameraPoseObject.getWorldPosition(position);
    const quaternion = new Quaternion();
    groups.cameraPoseObject.getWorldQuaternion(quaternion);
    viewer.camera.position.copy(position);
    // Cameras look down their -Z axis; poses face along +X.
    viewer.camera.quaternion.copy(
      quaternion.multiply(
        getQuaternionFromRotSeq([
          { axis: 'z', degrees: -90 },
          { axis: 'y', degrees: -90 },
        ]),
      ),
    );
    viewer.camera.updateMatrixWorld();
    // cameraPoseKey stands in for cameraPose, which may be a new array every render.
  }, [viewer, groups, fixedCamera, cameraPoseKey, origin, config]);

  const context = useMemo<Field3dContextValue | null>(
    () => (groups ? { fieldGroup: groups.field, assetPathPrefix, objectConfigs, urdfConfigs } : null),
    [groups, assetPathPrefix, objectConfigs, urdfConfigs],
  );

  return (
    <div ref={containerRef} className={cx('fwc-field3d', className)} style={style}>
      <canvas ref={canvasRef} />
      <Field3dContext.Provider value={context}>{children}</Field3dContext.Provider>
    </div>
  );
}

/** A pose for a model: [x, y, yaw°], or [x, y, z, qw, qx, qy, qz], or a separate translation and rotation. */
function objectPose(
  pose: readonly number[],
  translation: readonly number[] | undefined,
  rotation: readonly number[] | number | undefined,
): Pose3d {
  const toRotation = (r: readonly number[] | number): Rotation3d =>
    typeof r === 'number' ? getRotation3dFromRotSeq([{ axis: 'z', degrees: r }]) : (r.slice(0, 4).map((n) => num(n)) as Rotation3d);
  if (translation || rotation !== undefined) {
    const [x = 0, y = 0, z = 0] = (translation ?? []).map((n) => num(n));
    return { translation: [x, y, z], rotation: toRotation(rotation ?? [1, 0, 0, 0]) };
  }
  const values = pose.map((n) => num(n));
  if (values.length >= 7) return getPose3d(values.slice(0, 7));
  const [x = 0, y = 0, yaw = 0] = values;
  return { translation: [x, y, 0], rotation: toRotation(yaw) };
}

/** Keeps a group at a pose. The pose's numbers, not its identity, decide when it changed. */
function usePose(group: Object3D | null, pose: Pose3d) {
  const key = [...pose.translation, ...pose.rotation].join(',');
  useEffect(() => {
    if (group) updatePose(group, pose);
  }, [group, key]);
}

export interface Field3dObjectProps {
  /** The robot model, by name. Defaults to the first one. */
  name?: string;
  /** Where the robot is: [x, y, yaw in degrees], or [x, y, z, qw, qx, qy, qz]. Meters. */
  pose?: readonly number[];
  /** Where the robot is, as [x, y] or [x, y, z] in meters. Use with `rotation` in place of `pose`. */
  translation?: readonly number[];
  /** The robot's heading in degrees, or a quaternion [w, x, y, z]. Use with `translation` in place of `pose`. */
  rotation?: readonly number[] | number;
}

/** A robot model on a Field3d. */
export function Field3dObject({ name, pose = [0, 0, 0], translation, rotation }: Field3dObjectProps) {
  const context = useContext(Field3dContext);
  const group = useField3dGroup();
  const configs = context?.objectConfigs ?? defaultObjectConfigs;
  const config = configs.find((c) => c.name === name) ?? configs[0];
  const prefix = context?.assetPathPrefix ?? '.';

  useEffect(() => {
    if (!group || !config) return undefined;
    const object = placedGroup(config.rotations, config.position);
    group.add(object);
    let cancelled = false;
    const loader = new GLTFLoader();
    const srcs = [config.src, ...(config.components ?? []).map((c) => c.src)];
    Promise.all(srcs.map((src) => loader.loadAsync(joinPaths(prefix, src)))).then(
      (gltfs) => {
        if (cancelled) return;
        for (const gltf of gltfs) {
          adjustMaterials(gltf.scene);
          object.add(gltf.scene);
        }
      },
      () => {},
    );
    return () => {
      cancelled = true;
      group.remove(object);
    };
  }, [group, config, prefix]);

  usePose(group, objectPose(pose, translation, rotation));
  return null;
}

export interface Field3dUrdfProps {
  /** The URDF robot, by name. Defaults to the first one. */
  name?: string;
  /** Joint positions by joint name: radians for revolute joints, meters for prismatic ones. */
  jointValues?: Record<string, number>;
  /** Where the robot is: [x, y, yaw in degrees]. Meters. */
  pose?: readonly number[];
  /** Called with the robot once it's loaded, for instance to list its joints. */
  onUrdfLoad?: (robot: URDFRobot) => void;
}

/** A URDF robot on a Field3d, with joints that move. */
export function Field3dUrdf({ name, jointValues = {}, pose = [0, 0, 0], onUrdfLoad }: Field3dUrdfProps) {
  const context = useContext(Field3dContext);
  const group = useField3dGroup();
  const configs = context?.urdfConfigs ?? defaultUrdfConfigs;
  const config = configs.find((c) => c.name === name) ?? configs[0];
  const prefix = context?.assetPathPrefix ?? '.';
  const robot = useUrdf(group, config, prefix, onUrdfLoad);

  useJointValues(robot, jointValues);
  usePose(group, objectPose(pose.slice(0, 3), undefined, undefined));
  return null;
}

/** Loads a URDF robot into a group, and calls onLoad with it. */
function useUrdf(group: Object3D | null, config: UrdfConfig | undefined, prefix: string, onLoad?: (robot: URDFRobot) => void) {
  const [robot, setRobot] = useState<URDFRobot | null>(null);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;

  useEffect(() => {
    if (!group || !config) return undefined;
    const object = placedGroup(config.rotations, config.position);
    group.add(object);
    let cancelled = false;
    loadUrdf(config, prefix).then(
      (loaded) => {
        if (cancelled) return;
        object.add(loaded);
        setRobot(loaded);
        onLoadRef.current?.(loaded);
      },
      () => {},
    );
    return () => {
      cancelled = true;
      group.remove(object);
      setRobot(null);
    };
  }, [group, config, prefix]);

  return robot;
}

function useJointValues(robot: URDFRobot | null, jointValues: Record<string, number>) {
  const key = JSON.stringify(jointValues);
  useEffect(() => {
    robot?.setJointValues(jointValues);
    // key stands in for jointValues, which may be a new object every render.
  }, [robot, key]);
}

export interface Field3dPoseVisualizerProps {
  /** The pose to show: [x, y, yaw], [x, y, z, yaw], [x, y, z, roll, pitch, yaw] or [x, y, z, qw, qx, qy, qz]. Meters and degrees. */
  pose?: readonly number[];
}

/**
 * A pose on a Field3d, drawn as a small box with an arrow along each axis. Based on
 * PhotonVision's: https://github.com/PhotonVision/photonvision/blob/master/photon-client/src/components/app/photon-3d-visualizer.vue
 */
export function Field3dPoseVisualizer({ pose = [0, 0, 0] }: Field3dPoseVisualizerProps) {
  const group = useField3dGroup();
  const parts = useMemo(() => {
    const arrow = () => new ArrowHelper(new Vector3(1, 0, 0), new Vector3(0, 0, 0), 0.3, 0xff0000, 0.1, 0.05);
    const cube = new LineSegments(
      new EdgesGeometry(new BoxGeometry(0.2, 0.2, 0.2)),
      new LineBasicMaterial({ color: 0xf4d225, linewidth: 4 }),
    );
    return { cube, x: arrow(), y: arrow(), z: arrow() };
  }, []);

  useEffect(() => {
    if (!group) return undefined;
    group.add(parts.cube, parts.x, parts.y, parts.z);
    return () => {
      group.remove(parts.cube, parts.x, parts.y, parts.z);
    };
  }, [group, parts]);

  const key = pose.join(',');
  useEffect(() => {
    const pose3d = getPose3d(pose.map((n) => num(n)));
    const quaternion = rotation3dToQuaternion(pose3d.rotation);
    const [x, y, z] = pose3d.translation;
    parts.cube.position.set(x, y, z);
    parts.cube.rotation.setFromQuaternion(quaternion);
    // Arrows point along their Y axis.
    parts.x.rotation.setFromQuaternion(quaternion);
    parts.x.rotateZ(-Math.PI / 2);
    parts.x.position.set(x, y, z);
    parts.y.rotation.setFromQuaternion(quaternion);
    parts.y.position.set(x, y, z);
    parts.z.setRotationFromQuaternion(quaternion);
    parts.z.rotateX(Math.PI / 2);
    parts.z.position.set(x, y, z);
    // key stands in for pose, which may be a new array every render.
  }, [parts, key]);

  return null;
}

export interface UrdfProps extends StyleProps {
  /** The URDF robot, by name. Defaults to the first one. */
  name?: string;
  /** Joint positions by joint name: radians for revolute joints, meters for prismatic ones. */
  jointValues?: Record<string, number>;
  /** The color behind the robot. */
  backgroundColor?: string;
  /** Show the button to view the robot in VR. WebXR needs HTTPS. */
  enableVR?: boolean;
  /** Where URDF files are served from. Defaults to the page's folder. */
  assetPathPrefix?: string;
  /** The URDF robots to pick from by `name`. */
  urdfConfigs?: readonly UrdfConfig[];
  /** Called with the robot once it's loaded, for instance to list its joints. */
  onUrdfLoad?: (robot: URDFRobot) => void;
}

/** A URDF robot on its own, over a grid. Drag to orbit the camera. */
export function Urdf({
  name,
  jointValues = {},
  backgroundColor = 'black',
  enableVR = false,
  assetPathPrefix = '.',
  urdfConfigs = defaultUrdfConfigs,
  onUrdfLoad,
  className,
  style,
}: UrdfProps) {
  useStyles('field3d', css);
  const { containerRef, canvasRef, viewer } = useViewer((camera) => {
    camera.position.set(1, 1, 1);
    camera.lookAt(0, 0, 0.5);
    camera.up.set(0, 0, 1);
  });
  useViewerOptions(viewer, backgroundColor, enableVR, containerRef);

  const group = useMemo(() => {
    if (!viewer) return null;
    const grid = new Mesh(new PlaneGeometry(5, 5, 20, 20), new MeshBasicMaterial({ color: 0x00ff00, side: DoubleSide, wireframe: true }));
    viewer.scene.add(grid);
    const robotGroup = new Group();
    viewer.scene.add(robotGroup);
    return robotGroup;
  }, [viewer]);

  const config = urdfConfigs.find((c) => c.name === name) ?? urdfConfigs[0];
  const robot = useUrdf(group, config, assetPathPrefix, onUrdfLoad);
  useJointValues(robot, jointValues);

  return (
    <div ref={containerRef} className={cx('fwc-field3d', className)} style={style}>
      <canvas ref={canvasRef} />
    </div>
  );
}

export default Field3d;
