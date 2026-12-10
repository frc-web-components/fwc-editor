import { useEffect, useMemo, useRef, useState } from 'react';
import { num } from '../util.js';
import { useCanvasDraw } from './Canvas.js';
import type { CanvasDrawApi } from './Canvas.js';

const RETRY_MS = 5000;

/**
 * One camera stream. It keeps trying to load until an image arrives, at most once
 * every five seconds, and reports when it connects and disconnects.
 */
class StreamConnection {
  readonly src: string;
  image = new Image();
  connected = false;
  private disabled = false;
  private disposed = false;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private lastAttempt = -Infinity;
  private pendingAttempt?: ReturnType<typeof setTimeout>;
  private onChange: (connected: boolean) => void;

  constructor(src: string, onChange: (connected: boolean) => void) {
    this.src = src;
    this.onChange = onChange;
    this.scheduleAttempt();
  }

  setDisabled(disabled: boolean) {
    if (disabled === this.disabled) return;
    this.disabled = disabled;
    if (disabled) {
      clearTimeout(this.retryTimer);
      this.image.src = '';
    } else {
      this.scheduleAttempt();
    }
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.retryTimer);
    clearTimeout(this.pendingAttempt);
    this.image.onload = null;
    this.image.onerror = null;
    this.image.src = '';
  }

  /** Tries to load now, or when five seconds have passed since the last try. */
  private scheduleAttempt() {
    if (this.pendingAttempt) return;
    const wait = Math.max(0, this.lastAttempt + RETRY_MS - Date.now());
    this.pendingAttempt = setTimeout(() => {
      this.pendingAttempt = undefined;
      this.lastAttempt = Date.now();
      this.attempt();
    }, wait);
  }

  private attempt() {
    clearTimeout(this.retryTimer);
    if (this.disposed || this.disabled) return;
    if (this.image.complete && this.image.naturalHeight !== 0) return;

    this.retryTimer = setTimeout(() => this.scheduleAttempt(), RETRY_MS);
    this.image.onload = null;
    this.image.onerror = null;
    this.image.src = '';
    this.image = new Image();
    this.setConnected(false);
    this.image.onload = () => {
      this.setConnected(true);
      clearTimeout(this.retryTimer);
    };
    this.image.onerror = () => this.scheduleAttempt();
    this.image.src = this.src;
  }

  /** Called when drawing the image fails, as it does when the stream breaks. */
  drawFailed() {
    this.scheduleAttempt();
  }

  private setConnected(connected: boolean) {
    if (connected === this.connected) return;
    this.connected = connected;
    this.onChange(connected);
  }
}

/** The size of an image scaled to fit inside a box, keeping its proportions. */
function fit(image: { width: number; height: number }, box: { width: number; height: number }) {
  if ((image.height / image.width) * box.width > box.height) {
    return { width: (image.width / image.height) * box.height, height: box.height };
  }
  return { width: box.width, height: (image.height / image.width) * box.width };
}

export interface CanvasMjpgStreamProps {
  /** Camera stream URLs to try. The first one that connects is shown. A leading "mjpg:" is ignored. */
  srcs?: readonly string[];
  /** The width of the area the image fits in, in canvas pixels. Defaults to the canvas's width. */
  width?: number;
  /** The height of the area the image fits in, in canvas pixels. Defaults to the canvas's height. */
  height?: number;
  /** The top left corner of the area, in canvas pixels. */
  origin?: readonly [number, number] | readonly number[];
  /** The image to show until a stream connects. */
  waitImage?: string;
  /** Don't draw crosshairs over the stream. */
  hideCrosshair?: boolean;
  /** The crosshairs' color. */
  crosshairColor?: string;
  /** Streams with a higher z-index draw on top. */
  zIndex?: number;
}

/** An MJPEG camera stream on a Canvas, such as one from CameraServer or PhotonVision. */
export function CanvasMjpgStream({
  srcs = [],
  width,
  height,
  origin = [0, 0],
  waitImage = './no-camera-stream.jpg',
  hideCrosshair = false,
  crosshairColor = 'white',
  zIndex = 0,
}: CanvasMjpgStreamProps) {
  // Keyed by the URLs' text, so a new array with the same URLs doesn't reconnect.
  const srcsKey = srcs.join('\n');
  const urls = useMemo(() => (srcsKey ? srcsKey.split('\n') : []).map((src) => src.replace('mjpg:', '')), [srcsKey]);
  const [connectedSrc, setConnectedSrc] = useState<string>();
  const connections = useRef(new Map<string, StreamConnection>());

  const waitImageElement = useMemo(() => {
    const image = new Image();
    image.src = waitImage;
    return image;
  }, [waitImage]);

  useEffect(() => {
    const created = urls.map(
      (src) =>
        new StreamConnection(src, (connected) => {
          setConnectedSrc((current) => {
            if (connected) return current ?? src;
            return current === src ? undefined : current;
          });
        }),
    );
    connections.current = new Map(created.map((c) => [c.src, c]));
    return () => {
      created.forEach((c) => c.dispose());
      setConnectedSrc(undefined);
    };
  }, [urls]);

  // Once one stream connects, stop loading the others.
  useEffect(() => {
    for (const connection of connections.current.values()) {
      connection.setDisabled(!!connectedSrc && connection.src !== connectedSrc);
    }
  }, [connectedSrc, urls]);

  useCanvasDraw(({ canvas, ctx }: CanvasDrawApi) => {
    const box = { width: width || canvas.width, height: height || canvas.height };
    ctx.translate(num(origin[0]), num(origin[1]));
    const connection = connectedSrc ? connections.current.get(connectedSrc) : undefined;

    if (!connection) {
      if (!waitImageElement.complete || waitImageElement.naturalWidth === 0) return;
      const size = fit(waitImageElement, box);
      ctx.drawImage(waitImageElement, (box.width - size.width) / 2, (box.height - size.height) / 2, size.width, size.height);
      return;
    }

    if (!connection.connected) return;
    try {
      const size = fit(connection.image, box);
      const x = (box.width - size.width) / 2;
      const y = (box.height - size.height) / 2;
      ctx.drawImage(connection.image, x, y, size.width, size.height);

      if (!hideCrosshair) {
        ctx.strokeStyle = crosshairColor || 'white';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.setLineDash([7, 7]);
        ctx.moveTo(x, y + size.height / 2);
        ctx.lineTo(x + size.width, y + size.height / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.setLineDash([5, 5]);
        ctx.moveTo(x + size.width / 2, y);
        ctx.lineTo(x + size.width / 2, y + size.height);
        ctx.stroke();
      }
    } catch {
      connection.drawFailed();
    }
  }, zIndex);

  return null;
}
