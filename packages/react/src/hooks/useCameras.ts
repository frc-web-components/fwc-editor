import { useMemo } from 'react';
import { useMjpgStream } from './useMjpgStream.js';
import type { MjpgStream } from './useMjpgStream.js';
import { useNTTree } from './useNTTree.js';
import type { NTNode } from './useNTTree.js';
import { bool, str, strings } from './values.js';

/** A camera, as WPILib's CameraServer and PhotonVision publish it in the CameraPublisher table. */
export interface Camera {
  name: string;
  /** What the camera is, such as "usb:/dev/video0" or "cv:". */
  source: string;
  description: string;
  /** Whether the camera is plugged in and working. */
  connected: boolean;
  /** The URLs the camera's MJPEG stream can be at, one for each of the robot's addresses. */
  streams: readonly string[];
  /** The resolution, format and frame rate, such as "320x240 MJPEG 30 fps". */
  mode: string;
  /** The modes the camera supports. */
  modes: readonly string[];
}

const CAMERA_TABLE = '/CameraPublisher';

function readCamera(name: string, node: NTNode): Camera {
  const value = (topic: string) => node.children[topic]?.value;
  return {
    name,
    source: str(value('source')),
    description: str(value('description')),
    connected: bool(value('connected')),
    streams: strings(value('streams')).map((url) => url.replace('mjpg:', '')),
    mode: str(value('mode')),
    modes: strings(value('modes')),
  };
}

/** Every camera the robot streams, by name. */
export function useCameras(): readonly Camera[] {
  const tree = useNTTree(CAMERA_TABLE);
  return useMemo(
    () =>
      Object.entries(tree.children)
        .filter(([, node]) => node.children.streams)
        .map(([name, node]) => readCamera(name, node))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [tree],
  );
}

/** A camera by its name in CameraServer, or undefined until the robot has published it. */
export function useCamera(name: string): Camera | undefined {
  const cameras = useCameras();
  return cameras.find((camera) => camera.name === name);
}

export interface CameraStream extends MjpgStream {
  /** The camera, once the robot has published it. */
  camera?: Camera;
}

/**
 * Connects to a camera's stream by the camera's name.
 *
 * ```tsx
 * const front = useCameraStream('Front');
 * return (
 *   <div>
 *     <div ref={front.containerRef} style={{ width: 320, height: 240 }} />
 *     {!front.isConnected && <p>No picture</p>}
 *   </div>
 * );
 * ```
 */
export function useCameraStream(name: string): CameraStream {
  const camera = useCamera(name);
  const stream = useMjpgStream(camera?.streams);
  return { ...stream, camera };
}
