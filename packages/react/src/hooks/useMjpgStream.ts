import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const RETRY_MS = 5000;

/**
 * One camera stream. It keeps trying to load until an image arrives, at most once
 * every five seconds, and reports the image when it connects and undefined when it
 * disconnects.
 */
class StreamConnection {
  readonly src: string;
  private image = new Image();
  private connected = false;
  private disabled = false;
  private disposed = false;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private lastAttempt = -Infinity;
  private pendingAttempt?: ReturnType<typeof setTimeout>;
  private onChange: (image: HTMLImageElement | undefined) => void;

  constructor(src: string, onChange: (image: HTMLImageElement | undefined) => void) {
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
  scheduleAttempt() {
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

  private setConnected(connected: boolean) {
    if (connected === this.connected) return;
    this.connected = connected;
    this.onChange(connected ? this.image : undefined);
  }
}

export interface MjpgStream {
  /** Whether one of the streams is showing. */
  isConnected: boolean;
  /** The URL that connected. */
  src?: string;
  /**
   * The live image, once a stream connects. Draw it on a canvas with `ctx.drawImage(image)`
   * on every frame. Prefer it to an `<img>` of your own with `src`, which would stream the
   * camera a second time.
   */
  image?: HTMLImageElement;
  /** Shows the live image inside an element: `<div ref={stream.containerRef} />`. Leave the element empty. */
  containerRef: (element: HTMLElement | null) => void;
  /** Tries to connect again, for when drawing the image fails because the stream broke. */
  reconnect: () => void;
}

/**
 * Connects to an MJPEG camera stream. Takes every URL the camera may be at, shows the
 * first one that connects, and keeps trying until one does. A leading "mjpg:", which
 * CameraServer puts in front of its URLs, is ignored. For a camera by its name, use
 * useCameraStream.
 */
export function useMjpgStream(srcs: readonly string[] = []): MjpgStream {
  // Keyed by the URLs' text, so a new array with the same URLs doesn't reconnect.
  const srcsKey = srcs.join('\n');
  const urls = useMemo(() => (srcsKey ? srcsKey.split('\n') : []).map((src) => src.replace('mjpg:', '')), [srcsKey]);
  const [connected, setConnected] = useState<{ src: string; image: HTMLImageElement }>();
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const connections = useRef<StreamConnection[]>([]);
  const connectedSrc = connected?.src;
  const image = connected?.image;

  useEffect(() => {
    const created = urls.map(
      (src) =>
        new StreamConnection(src, (loaded) => {
          setConnected((current) => {
            if (loaded) return current ?? { src, image: loaded };
            return current?.src === src ? undefined : current;
          });
        }),
    );
    connections.current = created;
    return () => {
      created.forEach((c) => c.dispose());
      setConnected(undefined);
    };
  }, [urls]);

  // Once one stream connects, stop loading the others.
  useEffect(() => {
    for (const connection of connections.current) {
      connection.setDisabled(!!connectedSrc && connection.src !== connectedSrc);
    }
  }, [connectedSrc, urls]);

  useEffect(() => {
    if (!container || !image) return undefined;
    Object.assign(image.style, { display: 'block', width: '100%', height: '100%', objectFit: 'contain' });
    container.append(image);
    return () => image.remove();
  }, [container, image]);

  const reconnect = useCallback(() => {
    connections.current.find((c) => c.src === connectedSrc)?.scheduleAttempt();
  }, [connectedSrc]);

  return { isConnected: !!connected, src: connectedSrc, image, containerRef: setContainer, reconnect };
}
