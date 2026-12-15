import { useMemo } from 'react';
import { useMjpgStream } from '../../hooks/useMjpgStream.js';
import { num } from '../util.js';
import { useCanvasDraw } from './Canvas.js';
import type { CanvasDrawApi } from './Canvas.js';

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
  const { image, reconnect } = useMjpgStream(srcs);

  const waitImageElement = useMemo(() => {
    const image = new Image();
    image.src = waitImage;
    return image;
  }, [waitImage]);

  useCanvasDraw(({ canvas, ctx }: CanvasDrawApi) => {
    const box = { width: width || canvas.width, height: height || canvas.height };
    ctx.translate(num(origin[0]), num(origin[1]));

    if (!image) {
      if (!waitImageElement.complete || waitImageElement.naturalWidth === 0) return;
      const size = fit(waitImageElement, box);
      ctx.drawImage(waitImageElement, (box.width - size.width) / 2, (box.height - size.height) / 2, size.width, size.height);
      return;
    }

    try {
      const size = fit(image, box);
      const x = (box.width - size.width) / 2;
      const y = (box.height - size.height) / 2;
      ctx.drawImage(image, x, y, size.width, size.height);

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
      reconnect();
    }
  }, zIndex);

  return null;
}
