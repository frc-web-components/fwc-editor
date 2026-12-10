import { createContext, useContext, useEffect, useId, useMemo, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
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
.fwc-field-container {
  position: relative;
}
.fwc-field-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.fwc-field-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
`;

/** A point on the field. */
export interface FieldPoint {
  x: number;
  y: number;
}

/**
 * Converts between field coordinates and canvas pixels. Field coordinates are in the
 * field's `unit`, unless a function is given another, with x along the field's length
 * and y across it, measured from the `origin` alliance's wall.
 */
export interface FieldTransform {
  /** The field's length unit. */
  unit: string;
  /** The field's rotation unit. */
  rotationUnit: 'deg' | 'rad';
  /** Which alliance's wall the coordinates start from. */
  origin: 'red' | 'blue';
  /** How far the field is rotated on the page, in degrees counter-clockwise (the Field's `rotation` prop). */
  rotation: number;
  /** Canvas pixels per CSS pixel. Canvas pixels are device pixels, so this is the screen's pixel ratio. */
  pixelRatio: number;
  xToPx: (x: number, unit?: string) => number;
  yToPx: (y: number, unit?: string) => number;
  lengthToPx: (length: number, unit?: string) => number;
  pxToX: (px: number, unit?: string) => number;
  pxToY: (px: number, unit?: string) => number;
  pxToLength: (px: number, unit?: string) => number;
  /** Where the field is on the canvas, in pixels. */
  getFieldRectPx: () => { x: number; y: number; width: number; height: number };
  /** The field's size: its length along x and its width along y. */
  getFieldSize: (unit?: string) => { length: number; width: number };
}

/** What a field object's draw function gets: the canvas and the field's coordinate conversions. */
export interface FieldDrawApi extends FieldTransform {
  /** The canvas to draw on. It's saved before and restored after each object draws. */
  ctx: CanvasRenderingContext2D;
}

export type FieldDraw = (api: FieldDrawApi) => void;

/** A field object under the pointer, as field events list them. */
export interface FieldHit<T = unknown> {
  /** The object's `id`, if it was given one. */
  id?: string;
  /** The object's `data`, if it was given any. */
  data?: T;
}

/** A click, a press or a move of the pointer on the field. */
export interface FieldPointerEvent {
  /** Where the pointer is, in the field's unit. */
  x: number;
  y: number;
  /** The field's length unit, which `x` and `y` are in. */
  unit: string;
  /** Where the pointer is, in feet. */
  feet: FieldPoint;
  /** Where the pointer is, in meters. */
  meters: FieldPoint;
  /** Whether the pointer is on the field itself rather than on the image's border around it. */
  inField: boolean;
  /** The objects under the pointer that can be hit, topmost first. Empty over bare field. */
  objects: FieldHit[];
  /** The browser's event, for the button and the modifier keys. */
  nativeEvent: MouseEvent;
}

/** A field object being dragged. */
export interface FieldDragEvent extends FieldPointerEvent {
  /** Where the pointer was pressed, in the field's unit. */
  start: FieldPoint;
  /** How far the pointer moved since the last drag event, in the field's unit. Add it to the object's position to move it. */
  delta: FieldPoint;
}

/** @deprecated Use FieldPointerEvent, which has the same `feet` and `meters` and more. */
export type FieldClick = FieldPointerEvent;

/** What a field object can respond to. An object needs a hit test to get any of them. */
export interface FieldObjectEvents {
  onClick?: (event: FieldPointerEvent) => void;
  onDoubleClick?: (event: FieldPointerEvent) => void;
  /** A right click. The browser's menu isn't shown when the object handles it. */
  onContextMenu?: (event: FieldPointerEvent) => void;
  onPointerEnter?: (event: FieldPointerEvent) => void;
  onPointerLeave?: (event: FieldPointerEvent) => void;
  /** The object can be dragged when it has any of the drag handlers. */
  onDragStart?: (event: FieldDragEvent) => void;
  onDrag?: (event: FieldDragEvent) => void;
  onDragEnd?: (event: FieldDragEvent) => void;
}

/** A field object: what it draws, where it can be hit, and what it does when it is. */
export interface FieldObjectOptions<T = unknown> extends FieldObjectEvents {
  /** Draws the object on every frame. */
  draw?: FieldDraw;
  /**
   * Whether `point`, in the field's unit, is on the object. Objects without one are
   * only drawn: they aren't listed in field events and get none of their own.
   */
  hitTest?: (point: FieldPoint, field: FieldTransform, event: MouseEvent) => boolean;
  /** Names the object in field events. */
  id?: string;
  /** Anything to pass along in field events, such as the item the object draws. */
  data?: T;
  /** The cursor over the object. Defaults to "grab" when it can be dragged and "pointer" when it can be clicked. */
  cursor?: string;
}

/** Internal: HTML objects (FieldElement) sit above everything drawn on the canvas. */
interface FieldEntry extends FieldObjectOptions {
  html?: boolean;
}

const FieldContext = createContext<((id: string, entry: { current: FieldEntry }) => () => void) | null>(null);

/** Internal: registers any kind of field object. */
export function useFieldEntry(entry: FieldEntry): void {
  const register = useContext(FieldContext);
  const id = useId();
  const ref = useRef(entry);
  ref.current = entry;
  useEffect(() => register?.(id, ref), [register, id]);
}

/**
 * Makes the component it's called in an object on the Field it's inside of. The object
 * draws itself on every frame and, if it has a hit test, can be clicked, hovered and
 * dragged. FieldRobot and FieldPath are built with it.
 */
export function useFieldObject<T = unknown>(options: FieldObjectOptions<T>): void {
  useFieldEntry(options as FieldObjectOptions);
}

/** Draws on the Field this component is inside of, every frame. Use useFieldObject for objects that respond to the pointer. */
export function useFieldDraw(draw: FieldDraw): void {
  useFieldEntry({ draw });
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

const isDraggable = (o: FieldObjectEvents) => !!(o.onDrag || o.onDragStart || o.onDragEnd);
const isClickable = (o: FieldObjectEvents) => !!(o.onClick || o.onDoubleClick || o.onContextMenu);

/** How far, in CSS pixels, the pointer moves before a press on a draggable object becomes a drag. */
const DRAG_THRESHOLD = 3;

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
  /** The length unit of the objects' positions and sizes, and of the positions in events. */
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
  /**
   * Called when the field is clicked, with where and what was clicked. An object's own
   * onClick is called first; check `objects` to tell a click on an object from one on bare field.
   */
  onFieldClick?: (event: FieldPointerEvent) => void;
  onFieldDoubleClick?: (event: FieldPointerEvent) => void;
  /** A right click. The browser's menu isn't shown when this is set. */
  onFieldContextMenu?: (event: FieldPointerEvent) => void;
  onFieldPointerDown?: (event: FieldPointerEvent) => void;
  /** The pointer moved over the field, or while dragging. */
  onFieldPointerMove?: (event: FieldPointerEvent) => void;
  onFieldPointerUp?: (event: FieldPointerEvent) => void;
  /** The pointer left the field. */
  onFieldPointerLeave?: (event: FieldPointerEvent) => void;
  /** The objects to draw: FieldRobot, FieldPath, FieldElement and components that use useFieldObject. */
  children?: ReactNode;
}

/** A top-down field image with robots, paths and your own objects on it. */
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
  onFieldDoubleClick,
  onFieldContextMenu,
  onFieldPointerDown,
  onFieldPointerMove,
  onFieldPointerUp,
  onFieldPointerLeave,
  children,
  className,
  style,
}: FieldProps) {
  useStyles('field', css);
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { entries, register } = useRegistry<{ current: FieldEntry }>();

  const config = fieldConfigs.find((c) => c.game === game) ?? fieldConfigs[0] ?? defaultFieldConfigs[0];

  // Field coordinates to canvas pixels and back. Built each render and read by the
  // draw loop and the event handlers through a ref, so they always use the latest props.
  const transform = useMemo((): FieldTransform & { cropPercent: () => { x1: number; y1: number; x2: number; y2: number } } => {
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

    const getFieldRectPx = () => {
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
    // Canvas pixels per field unit (the config's), along x and along y.
    const scale = () => {
      const rect = getFieldRectPx();
      return { rect, x: rect.width / config.size[0], y: rect.height / config.size[1] };
    };

    const xToPx = (x: number, xUnit: string = unit) => {
      const s = scale();
      if (s.rect.width === 0) return 0;
      const px = convertUnit(x, xUnit, config.unit) * s.x;
      return isRed ? s.rect.x + s.rect.width - px : s.rect.x + px;
    };
    const yToPx = (y: number, yUnit: string = unit) => {
      const s = scale();
      if (s.rect.height === 0) return 0;
      const px = convertUnit(y, yUnit, config.unit) * s.y;
      return isRed ? s.rect.y + px : s.rect.y + s.rect.height - px;
    };
    const lengthToPx = (length: number, lengthUnit: string = unit) => convertUnit(length, lengthUnit, config.unit) * scale().x;

    const pxToX = (px: number, toUnit: string = unit) => {
      const s = scale();
      if (s.x === 0) return 0;
      return convertUnit((isRed ? s.rect.x + s.rect.width - px : px - s.rect.x) / s.x, config.unit, toUnit);
    };
    const pxToY = (py: number, toUnit: string = unit) => {
      const s = scale();
      if (s.y === 0) return 0;
      return convertUnit((isRed ? py - s.rect.y : s.rect.y + s.rect.height - py) / s.y, config.unit, toUnit);
    };
    const pxToLength = (px: number, toUnit: string = unit) => {
      const s = scale().x;
      return s === 0 ? 0 : convertUnit(px / s, config.unit, toUnit);
    };

    return {
      unit,
      rotationUnit,
      origin,
      rotation,
      get pixelRatio() {
        const canvas = canvasRef.current;
        return canvas && canvas.clientWidth ? canvas.width / canvas.clientWidth : window.devicePixelRatio;
      },
      xToPx,
      yToPx,
      lengthToPx,
      pxToX,
      pxToY,
      pxToLength,
      getFieldRectPx,
      getFieldSize: (toUnit: string = unit) => ({
        length: convertUnit(config.size[0], config.unit, toUnit),
        width: convertUnit(config.size[1], config.unit, toUnit),
      }),
      cropPercent,
    };
  }, [config, cropType, cropLeft, cropTop, cropRight, cropBottom, unit, rotationUnit, origin, rotation]);

  const latest = useRef({ transform, config, showGrid, gridSize });
  latest.current = { transform, config, showGrid, gridSize };

  useAnimationFrame(() => {
    const root = rootRef.current;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!root || !container || !canvas || !ctx) return;
    const { transform: f, config: c, showGrid: grid, gridSize: step } = latest.current;
    const image = getImage(c.image);
    if (!image.loaded) return;

    // Size the container to the cropped image, scaled to fit once rotated.
    const crop = f.cropPercent();
    const imageWidth = (crop.x2 - crop.x1) * image.width;
    const imageHeight = (crop.y2 - crop.y1) * image.height;
    const bounds = rotatedBounds(imageWidth, imageHeight, (f.rotation * Math.PI) / 180);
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

    const rect = f.getFieldRectPx();
    ctx.rect(rect.x, rect.y, rect.width, rect.height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'yellow';
    ctx.stroke();

    if (grid && step > 0) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'gray';
      const { length, width } = f.getFieldSize();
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

    const { cropPercent: _, ...fieldTransform } = f;
    const api: FieldDrawApi = { ...fieldTransform, ctx };
    let draggable = false;
    for (const entry of entries.current.values()) {
      const { draw, hitTest } = entry.current;
      if (hitTest && isDraggable(entry.current)) draggable = true;
      if (!draw) continue;
      ctx.save();
      ctx.beginPath();
      draw(api);
      ctx.restore();
    }
    // Touch dragging would scroll the page instead, so turn that off while something can be dragged.
    root.style.touchAction = draggable ? 'none' : '';
  });

  // ---- pointer events ------------------------------------------------------------

  const pointer = useRef<{
    hovered?: { current: FieldEntry };
    drag?: {
      entry: { current: FieldEntry };
      pointerId: number;
      clientX: number;
      clientY: number;
      start: FieldPoint;
      last: FieldPoint;
      started: boolean;
    };
    /** The click that ends a drag isn't a click. */
    skipClick?: boolean;
  }>({});

  /** A point on the page to canvas pixels, undoing the field's rotation. */
  const clientToCanvas = (clientX: number, clientY: number): FieldPoint => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || !container.offsetWidth) return { x: 0, y: 0 };
    const box = container.getBoundingClientRect();
    const radians = (latest.current.transform.rotation * Math.PI) / 180;
    // The page may be zoomed or scaled around the field; offsetWidth isn't.
    const zoom = box.width / rotatedBounds(container.offsetWidth, container.offsetHeight, radians).width || 1;
    const dx = (clientX - (box.left + box.width / 2)) / zoom;
    const dy = (clientY - (box.top + box.height / 2)) / zoom;
    // The container is turned by rotate(-rotation); turn the point back by +rotation.
    const localX = dx * Math.cos(radians) - dy * Math.sin(radians) + container.offsetWidth / 2;
    const localY = dx * Math.sin(radians) + dy * Math.cos(radians) + container.offsetHeight / 2;
    return { x: localX * (canvas.width / canvas.clientWidth), y: localY * (canvas.height / canvas.clientHeight) };
  };

  /** Builds the event for a pointer at the page position of `ev`, and finds what's under it, topmost first. */
  const locate = (ev: MouseEvent) => {
    const f = latest.current.transform;
    const px = clientToCanvas(ev.clientX, ev.clientY);
    const x = f.pxToX(px.x);
    const y = f.pxToY(px.y);
    const point = { x, y };
    const hits: { current: FieldEntry }[] = [];
    for (const entry of entries.current.values()) {
      try {
        if (entry.current.hitTest?.(point, f, ev)) hits.push(entry);
      } catch (e) {
        console.error('[Field] hitTest threw', e);
      }
    }
    // Later objects are drawn over earlier ones, and HTML elements over the canvas.
    hits.reverse().sort((a, b) => Number(!!b.current.html) - Number(!!a.current.html));
    const { length, width } = f.getFieldSize();
    const event: FieldPointerEvent = {
      x,
      y,
      unit: f.unit,
      feet: { x: f.pxToX(px.x, 'ft'), y: f.pxToY(px.y, 'ft') },
      meters: { x: f.pxToX(px.x, 'm'), y: f.pxToY(px.y, 'm') },
      inField: x >= 0 && y >= 0 && x <= length && y <= width,
      objects: hits.map((h) => ({ id: h.current.id, data: h.current.data })),
      nativeEvent: ev,
    };
    return { event, hits, point };
  };

  const setCursor = (cursor: string) => {
    if (rootRef.current && rootRef.current.style.cursor !== cursor) rootRef.current.style.cursor = cursor;
  };

  const hover = (event: FieldPointerEvent, top: { current: FieldEntry } | undefined) => {
    const p = pointer.current;
    if (p.hovered !== top) {
      p.hovered?.current.onPointerLeave?.(event);
      p.hovered = top;
      top?.current.onPointerEnter?.(event);
    }
    const o = top?.current;
    setCursor(o ? (o.cursor ?? (isDraggable(o) ? 'grab' : isClickable(o) ? 'pointer' : '')) : '');
  };

  const dragEvent = (event: FieldPointerEvent, point: FieldPoint): FieldDragEvent => {
    const drag = pointer.current.drag!;
    return { ...event, start: drag.start, delta: { x: point.x - drag.last.x, y: point.y - drag.last.y } };
  };

  const endDrag = (event: FieldPointerEvent, point: FieldPoint) => {
    const drag = pointer.current.drag;
    if (!drag) return;
    if (drag.started) {
      drag.entry.current.onDragEnd?.(dragEvent(event, point));
      pointer.current.skipClick = true;
    }
    if (rootRef.current?.hasPointerCapture(drag.pointerId)) rootRef.current.releasePointerCapture(drag.pointerId);
    pointer.current.drag = undefined;
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    const { event, hits, point } = locate(e.nativeEvent);
    pointer.current.skipClick = false;
    const top = hits[0];
    if (e.button === 0 && top && isDraggable(top.current)) {
      pointer.current.drag = {
        entry: top,
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        start: point,
        last: point,
        started: false,
      };
      rootRef.current?.setPointerCapture(e.pointerId);
    }
    onFieldPointerDown?.(event);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const { event, hits, point } = locate(e.nativeEvent);
    const drag = pointer.current.drag;
    if (drag && drag.pointerId === e.pointerId) {
      if (!drag.started && Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) >= DRAG_THRESHOLD) {
        drag.started = true;
        drag.entry.current.onDragStart?.(dragEvent(event, drag.start));
      }
      if (drag.started) {
        drag.entry.current.onDrag?.(dragEvent(event, point));
        drag.last = point;
        setCursor(drag.entry.current.cursor ?? 'grabbing');
      }
    } else {
      hover(event, hits[0]);
    }
    onFieldPointerMove?.(event);
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    const { event, hits, point } = locate(e.nativeEvent);
    if (pointer.current.drag?.pointerId === e.pointerId) endDrag(event, point);
    hover(event, hits[0]);
    onFieldPointerUp?.(event);
  };

  const onPointerCancel = (e: ReactPointerEvent) => {
    const { event, point } = locate(e.nativeEvent);
    if (pointer.current.drag?.pointerId === e.pointerId) endDrag(event, point);
  };

  const onPointerLeave = (e: ReactPointerEvent) => {
    if (pointer.current.drag) return;
    const { event } = locate(e.nativeEvent);
    hover(event, undefined);
    onFieldPointerLeave?.(event);
  };

  const click =
    (pick: (o: FieldEntry) => ((event: FieldPointerEvent) => void) | undefined, onField?: (event: FieldPointerEvent) => void) =>
    (e: ReactMouseEvent) => {
      const { event, hits } = locate(e.nativeEvent);
      const handler = hits[0] && pick(hits[0].current);
      if (e.type === 'contextmenu' && (handler || onField)) e.preventDefault();
      if (e.type === 'click' && pointer.current.skipClick) {
        pointer.current.skipClick = false;
        return;
      }
      handler?.(event);
      onField?.(event);
    };

  return (
    <div
      ref={rootRef}
      className={cx('fwc-field', className)}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={onPointerLeave}
      onClick={click((o) => o.onClick, onFieldClick)}
      onDoubleClick={click((o) => o.onDoubleClick, onFieldDoubleClick)}
      onContextMenu={click((o) => o.onContextMenu, onFieldContextMenu)}
    >
      <div ref={containerRef} className="fwc-field-container" style={{ transform: `rotate(${-rotation}deg)` }}>
        <canvas ref={canvasRef} className="fwc-field-canvas" />
        <div className="fwc-field-overlay">
          <FieldContext.Provider value={register}>{children}</FieldContext.Provider>
        </div>
      </div>
    </div>
  );
}

export default Field;
