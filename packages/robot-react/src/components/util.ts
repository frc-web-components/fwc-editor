// Helpers shared by the components.

import { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

/** Props every component's outer element takes. */
export interface StyleProps {
  /** Class names for the outer element. */
  className?: string;
  /** Inline styles for the outer element. */
  style?: CSSProperties;
}

/** Joins class names, skipping empty ones. */
export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Adds a component's CSS to the page the first time the component renders. Each
 * sheet is added once per document, near the start of <head> and after the sheets
 * added before it, so that the app's own stylesheets, which come later, win when
 * their selectors are as specific.
 */
export function useStyles(id: string, css: string): void {
  useInsertionEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.head.querySelector(`style[data-fwc="${id}"]`)) return;
    const style = document.createElement('style');
    style.setAttribute('data-fwc', id);
    style.textContent = css;
    const added = document.head.querySelectorAll('style[data-fwc]');
    const last = added[added.length - 1];
    if (last) last.after(style);
    else document.head.prepend(style);
  }, [id, css]);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(value, min));
}

/** A number prop that may arrive as something else from NetworkTables. */
export function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && !Number.isNaN(value) ? value : fallback;
}

/**
 * State that starts from a prop and follows it whenever the prop changes, but that
 * the component can also change itself, as when a toggle button is clicked. This
 * keeps components working whether or not the app feeds the change back.
 *
 * The prop counts as changed when `key` changes. It defaults to the prop itself;
 * pass something like JSON.stringify(prop) for arrays and objects, which are often
 * new on every render.
 */
export function useSyncedState<T>(prop: T, key: unknown = prop): [T, (value: T) => void] {
  const [value, setValue] = useState(prop);
  const [prevKey, setPrevKey] = useState(key);
  if (!Object.is(prevKey, key)) {
    setPrevKey(key);
    setValue(prop);
  }
  return [value, setValue];
}

export interface Size {
  width: number;
  height: number;
}

/** The size of an element, kept up to date with a ResizeObserver. */
export function useElementSize<T extends Element>(): [(element: T | null) => void, Size, T | null] {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  // A layout effect measures before the first paint, so size-dependent drawings don't
  // show a frame drawn for 0x0. The observer catches later changes.
  useLayoutEffect(() => {
    if (!element) return undefined;
    const update = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return [setElement, size, element];
}

/** Calls `callback` on every animation frame while the component is mounted. */
export function useAnimationFrame(callback: (time: number) => void): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    let frame = requestAnimationFrame(function loop(time) {
      callbackRef.current(time);
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
}

/**
 * Lets child components register with a parent that draws them, such as a field or
 * a canvas. Entries are kept in the order they registered, which for children that
 * register on mount is the order they appear in.
 */
export function useRegistry<T>(): {
  entries: { readonly current: Map<string, T> };
  register: (id: string, entry: T) => () => void;
  version: number;
} {
  const entries = useRef(new Map<string, T>());
  const [version, setVersion] = useState(0);
  const register = useCallback((id: string, entry: T) => {
    entries.current.set(id, entry);
    setVersion((v) => v + 1);
    return () => {
      entries.current.delete(id);
      setVersion((v) => v + 1);
    };
  }, []);
  return { entries, register, version };
}

let measureContext: CanvasRenderingContext2D | null | undefined;

/** The width of a line of text in pixels, for laying out SVG labels before they render. */
export function measureText(text: string, font: string): number {
  if (measureContext === undefined) {
    measureContext = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }
  if (!measureContext) return text.length * 7;
  measureContext.font = font;
  return measureContext.measureText(text).width;
}

/**
 * Round tick values covering [min, max], about `count` of them, at steps of 1, 2 or
 * 5 times a power of ten (the same steps d3's linear scale uses).
 */
export function niceTicks(min: number, max: number, count = 10): number[] {
  if (!(Number.isFinite(min) && Number.isFinite(max)) || count <= 0) return [];
  const reverse = max < min;
  const lo = reverse ? max : min;
  const hi = reverse ? min : max;
  if (lo === hi) return [lo];
  const rawStep = (hi - lo) / count;
  const power = Math.floor(Math.log10(rawStep));
  const error = rawStep / 10 ** power;
  const factor = error >= Math.sqrt(50) ? 10 : error >= Math.sqrt(10) ? 5 : error >= Math.sqrt(2) ? 2 : 1;
  const step = factor * 10 ** power;
  const ticks: number[] = [];
  const start = Math.ceil(lo / step);
  const end = Math.floor(hi / step);
  for (let i = start; i <= end; i += 1) {
    // Rounding to the step's precision keeps 0.1 * 3 from printing as 0.30000000000000004.
    ticks.push(Number((i * step).toFixed(Math.max(0, -power + 1))));
  }
  return reverse ? ticks.reverse() : ticks;
}

/** Formats a tick value the way d3's default tick format does for linear scales. */
export function formatTick(value: number, ticks: number[]): string {
  if (ticks.length < 2) return String(value);
  const step = Math.abs(ticks[1] - ticks[0]);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return value.toFixed(decimals).replace('-', '−');
}
