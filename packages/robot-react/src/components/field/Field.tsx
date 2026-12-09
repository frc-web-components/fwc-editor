import { createContext, useContext, useEffect, useId, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { cx, useAnimationFrame, useRegistry, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';
import { fieldConfigs as defaultFieldConfigs } from './fieldConfigs.js';
import type { FieldConfig } from './fieldConfigs.js';
import { baseUnit, convertUnit } from './units.js';

const css = `
.fwc-field {
  display: inline-flex;
  position: relative;
  width: 500px;
  height: 300px;
  justify-content: center;
  align-items: center;
}
.fwc-field-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
`;

/** What a field object's draw function gets: the canvas and conversions from field units to canvas pixels. */
export interface FieldDrawApi {
  /** The canvas to draw on. It's saved before and restored after each object draws. */
  ctx: CanvasRenderingContext2D;
  /** The field's length unit. */
  unit: string;
  /** The field's rotation unit. */
  rotationUnit: 'deg' | 'rad';
  /** Which alliance's wall the coordinates start from. */
  origin: 'red' | 'blue';
  xToPx: (x: number, unit?: string) => number;
  yToPx: (y: number, unit?: string) => number;
  lengthToPx: (length: number, unit?: string) => number;
  /** Where the field is on the canvas, in pixels. */
  getFieldRectPx: () => { x: number; y: number; width: number; height: number };
}

export type FieldDraw = (api: FieldDrawApi) => void;

const FieldContext = createContext<((id: string, draw: { current: FieldDraw }) => () => void) | null>(null);

/**
 * Draws on the Field this component is inside of, every frame. Use it to make your
 * own field objects; FieldRobot and FieldPath are built with it.
 */
export function useFieldDraw(draw: FieldDraw): void {
  const register = useContext(FieldContext);
  const id = useId();
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => register?.(id, drawRef), [register, id]);
}

interface LoadedImage {
  image: HTMLImageElement;
  loaded: boolean;
  width: number;
  height: number;
}

const images = new Map<string, LoadedImage>();

function getImage(src: string): LoadedImage {
  let entry = images.get(src);
  if (!entry) {
    const image = new Image();
    const created: LoadedImage = { image, loaded: false, width: 0, height: 0 };
    image.onload = () => {
      created.loaded = true;
      created.width = image.width;
      created.height = image.height;
    };
    image.src = src;
    images.set(src, created);
    entry = created;
  }
  return entry;
}

/** The size of the box a rectangle fills once it's rotated. */
function rotatedBounds(width: number, height: number, radians: number) {
  return {
    width: Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians)),
    height: Math.abs(width * Math.sin(radians)) + Math.abs(height * Math.cos(radians)),
  };
}

/** Where a click landed on the field. */
export interface FieldClick {
  feet: { x: number; y: number };
  meters: { x: number; y: number };
}

export interface FieldProps extends StyleProps {
  /** The field to draw, by its game's name. */
  game?: string;
  /** The fields to pick from by `game`. Defaults to the built-in ones. */
  fieldConfigs?: readonly FieldConfig[];
  /** Crop the top of the image. A fraction of its height, or a distance when `cropType` is "distance". */
  cropTop?: number;
  /** Where to crop the bottom of the image. A fraction of its height, or a distance when `cropType` is "distance". */
  cropBottom?: number;
  /** Crop the left of the image. A fraction of its width, or a distance when `cropType` is "distance". */
  cropLeft?: number;
  /** Where to crop the right of the image. A fraction of its width, or a distance when `cropType` is "distance". */
  cropRight?: number;
  /** How the crop props are measured: as fractions of the image, or as distances on the field in `unit`. */
  cropType?: 'percent' | 'distance';
  /** The length unit of the objects' positions and sizes. */
  unit?: string;
  /** The unit of the objects' rotations. */
  rotationUnit?: 'deg' | 'rad';
  /** Rotate the whole field, in degrees counter-clockwise. */
  rotation?: number;
  /** Draw grid lines. */
  showGrid?: boolean;
  /** The space between grid lines, in `unit`. */
  gridSize?: number;
  /** Which alliance's wall the coordinates start from. */
  origin?: 'red' | 'blue';
  /** Called with where the field was clicked. */
  onFieldClick?: (click: FieldClick) => void;
  /** The objects to draw: FieldRobot, FieldPath and components that use useFieldDraw. */
  children?: ReactNode;
}

/** A top-down field image with robots and paths drawn on it. */
export function Field({
  game,
  fieldConfigs = defaultFieldConfigs,
  cropTop,
  cropBottom,
  cropLeft,
  cropRight,
  cropType = 'percent',
  unit = baseUnit,
  rotationUnit = 'rad',
  rotation = 0,
  showGrid = false,
  gridSize = 1,
  origin = 'blue',
  onFieldClick,
  children,
  className,
  style,
}: FieldProps) {
  useStyles('field', css);
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { entries, register } = useRegistry<{ current: FieldDraw }>();

  const config = fieldConfigs.find((c) => c.game === game) ?? fieldConfigs[0] ?? defaultFieldConfigs[0];

  // Field coordinates to canvas pixels and back. Built each render and read by the
  // draw loop through a ref, so the loop always uses the latest props.
  const field = useMemo(() => {
    const cropPercent = () => {
      if (cropType === 'percent') {
        return { x1: cropLeft ?? 0, y1: cropTop ?? 0, x2: cropRight ?? 1, y2: cropBottom ?? 1 };
      }
      const { loaded, width, height } = getImage(config.image);
      if (!loaded) return { x1: 0, y1: 0, x2: 1, y2: 1 };
      const { corners, size } = config;
      const x1Corner = corners.topLeft[0] / width;
      const y1Corner = corners.topLeft[1] / height;
      const widthPercent = corners.bottomRight[0] / width - x1Corner;
      const heightPercent = corners.bottomRight[1] / height - y1Corner;
      const toConfig = (n: number) => convertUnit(n, unit, config.unit);
      return {
        x1: x1Corner + (widthPercent * toConfig(cropLeft ?? 0)) / size[0],
        y1: y1Corner + (heightPercent * toConfig(cropTop ?? 0)) / size[1],
        x2: x1Corner + (widthPercent * (cropRight !== undefined ? toConfig(cropRight) : size[0])) / size[0],
        y2: y1Corner + (heightPercent * (cropBottom !== undefined ? toConfig(cropBottom) : size[1])) / size[1],
      };
    };

    const fieldRectPx = () => {
      const { loaded, width, height } = getImage(config.image);
      const canvas = canvasRef.current;
      if (!loaded || !canvas) return { x: 0, y: 0, width: 0, height: 0 };
      const { corners } = config;
      const x1 = corners.topLeft[0] / width;
      const y1 = corners.topLeft[1] / height;
      const x2 = corners.bottomRight[0] / width;
      const y2 = corners.bottomRight[1] / height;
      const crop = cropPercent();
      const fullWidth = canvas.width / (crop.x2 - crop.x1);
      const fullHeight = canvas.height / (crop.y2 - crop.y1);
      return {
        x: (x1 - crop.x1) * fullWidth,
        y: (y1 - crop.y1) * fullHeight,
        width: (x2 - x1) * fullWidth,
        height: (y2 - y1) * fullHeight,
      };
    };

    const isRed = origin === 'red';

    const xToPx = (x: number, xUnit: string = unit) => {
      const rect = fieldRectPx();
      if (rect.width === 0) return 0;
      const px = convertUnit(x, xUnit, config.unit) * (rect.width / config.size[0]);
      return isRed ? rect.x + rect.width - px : rect.x + px;
    };

    const yToPx = (y: number, yUnit: string = unit) => {
      const rect = fieldRectPx();
      if (rect.height === 0) return 0;
      const px = convertUnit(y, yUnit, config.unit) * (rect.height / config.size[1]);
      return isRed ? rect.y + px : rect.y + rect.height - px;
    };

    const lengthToPx = (length: number, lengthUnit: string = unit) => {
      const rect = fieldRectPx();
      if (rect.width === 0) return 0;
      return convertUnit(length, lengthUnit, config.unit) * (rect.width / config.size[0]);
    };

    /** A click position, in CSS pixels on the canvas, to field coordinates. */
    const pxToXY = (offsetX: number, offsetY: number, toUnit: string) => {
      const canvas = canvasRef.current;
      const rect = fieldRectPx();
      if (!canvas || rect.width === 0) return { x: 0, y: 0 };
      const px = offsetX * (canvas.width / canvas.clientWidth);
      const py = offsetY * (canvas.height / canvas.clientHeight);
      const pxPerX = rect.width / config.size[0];
      const pxPerY = rect.height / config.size[1];
      const x = isRed ? (rect.x + rect.width - px) / pxPerX : (px - rect.x) / pxPerX;
      const y = isRed ? (py - rect.y) / pxPerY : (rect.y + rect.height - py) / pxPerY;
      return { x: convertUnit(x, config.unit, toUnit), y: convertUnit(y, config.unit, toUnit) };
    };

    return { cropPercent, fieldRectPx, xToPx, yToPx, lengthToPx, pxToXY };
  }, [config, cropType, cropLeft, cropTop, cropRight, cropBottom, unit, origin]);

  const latest = useRef({ field, config, rotation, showGrid, gridSize, unit, rotationUnit, origin });
  latest.current = { field, config, rotation, showGrid, gridSize, unit, rotationUnit, origin };

  useAnimationFrame(() => {
    const root = rootRef.current;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!root || !container || !canvas || !ctx) return;
    const { field: f, config: c, rotation: rot, showGrid: grid, gridSize: step } = latest.current;
    const image = getImage(c.image);
    if (!image.loaded) return;

    // Size the container to the cropped image, scaled to fit once rotated.
    const crop = f.cropPercent();
    const imageWidth = (crop.x2 - crop.x1) * image.width;
    const imageHeight = (crop.y2 - crop.y1) * image.height;
    const bounds = rotatedBounds(imageWidth, imageHeight, (rot * Math.PI) / 180);
    const fitWidth =
      (root.clientWidth / bounds.width) * bounds.height <= root.clientHeight
        ? root.clientWidth
        : (root.clientHeight / bounds.height) * bounds.width;
    const scale = fitWidth / bounds.width;
    container.style.width = `${imageWidth * scale}px`;
    container.style.height = `${imageHeight * scale}px`;

    // Setting the canvas size also clears it.
    canvas.width = canvas.clientWidth * window.devicePixelRatio;
    canvas.height = canvas.clientHeight * window.devicePixelRatio;
    ctx.drawImage(image.image, crop.x1 * image.width, crop.y1 * image.height, imageWidth, imageHeight, 0, 0, canvas.width, canvas.height);

    const rect = f.fieldRectPx();
    ctx.rect(rect.x, rect.y, rect.width, rect.height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'yellow';
    ctx.stroke();

    if (grid && step > 0) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'gray';
      const toUnit = (n: number) => convertUnit(n, c.unit, latest.current.unit);
      const [length, width] = [toUnit(c.size[0]), toUnit(c.size[1])];
      for (let x = 0; x <= length; x += step) {
        ctx.beginPath();
        ctx.moveTo(f.xToPx(x), f.yToPx(0));
        ctx.lineTo(f.xToPx(x), f.yToPx(width));
        ctx.stroke();
      }
      for (let y = 0; y <= width; y += step) {
        ctx.beginPath();
        ctx.moveTo(f.xToPx(0), f.yToPx(y));
        ctx.lineTo(f.xToPx(length), f.yToPx(y));
        ctx.stroke();
      }
    }

    const api: FieldDrawApi = {
      ctx,
      unit: latest.current.unit,
      rotationUnit: latest.current.rotationUnit,
      origin: latest.current.origin,
      xToPx: f.xToPx,
      yToPx: f.yToPx,
      lengthToPx: f.lengthToPx,
      getFieldRectPx: f.fieldRectPx,
    };
    for (const draw of entries.current.values()) {
      ctx.save();
      ctx.beginPath();
      draw.current(api);
      ctx.restore();
    }
  });

  return (
    <div ref={rootRef} className={cx('fwc-field', className)} style={style}>
      <div ref={containerRef} style={{ transform: `rotate(${-rotation}deg)` }}>
        <canvas
          ref={canvasRef}
          className="fwc-field-canvas"
          onClick={(ev) => {
            if (!onFieldClick) return;
            const { offsetX, offsetY } = ev.nativeEvent;
            onFieldClick({ feet: field.pxToXY(offsetX, offsetY, 'ft'), meters: field.pxToXY(offsetX, offsetY, 'm') });
          }}
        />
      </div>
      <FieldContext.Provider value={register}>{children}</FieldContext.Provider>
    </div>
  );
}

export default Field;
