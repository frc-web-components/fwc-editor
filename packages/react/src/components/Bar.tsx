import { useRef } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { clamp, cx, num, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-bar {
  display: inline-block;
  position: relative;
  width: 300px;
  height: 20px;
  background: var(--frc-bar-background, #ddd);
  color: var(--frc-bar-color, black);
  font-size: 15px;
  line-height: 18px;
  text-align: center;
  user-select: none;
}
.fwc-bar-foreground {
  position: absolute;
  top: 0;
  height: 100%;
  background: var(--frc-bar-foreground, lightblue);
  border-radius: 3px;
  pointer-events: none;
}
.fwc-bar-content {
  position: relative;
}
.fwc-bar-dragger {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  width: 100%;
  touch-action: none;
}
`;

export interface BarProps extends StyleProps {
  /** The value the bar fills to. */
  value?: number;
  /** The value at the left end. */
  min?: number;
  /** The value at the right end. */
  max?: number;
  /** The value the bar fills from. */
  center?: number;
  /** Content drawn over the bar, such as its value as text. */
  children?: ReactNode;
  /** Called with the value under the pointer while the bar is dragged. Without it the bar can't be dragged. */
  onDrag?: (value: number) => void;
}

/** The position and size of the filled part of a bar, as percentages. */
export function barForeground(value: number, min: number, max: number, center: number): CSSProperties {
  const val = clamp(value, min, max);
  const range = max - min || 1;
  const pct = (n: number) => `${(Math.abs(n) / range) * 100}%`;

  if (max < center) {
    return { width: pct(val - max), left: 'auto', right: 0 };
  }
  if (min > center) {
    return { width: pct(val - min), left: 0, right: 'auto' };
  }
  if (val > center) {
    return { width: pct(val - center), left: pct(min - center), right: 'auto' };
  }
  return { width: pct(val - center), left: 'auto', right: pct(max - center) };
}

/** A horizontal bar filled from `center` to `value`. */
export function Bar({ value = 0, min = -1, max = 1, center = 0, children, onDrag, className, style }: BarProps) {
  useStyles('bar', css);
  const rootRef = useRef<HTMLDivElement>(null);
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);

  const dragTo = (ev: PointerEvent) => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect || !onDrag) return;
    const position = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    onDrag(lo + (hi - lo) * position);
  };

  return (
    <div ref={rootRef} className={cx('fwc-bar', className)} style={style}>
      <div className="fwc-bar-foreground" style={barForeground(num(value), lo, hi, num(center))} />
      <div className="fwc-bar-content">{children}</div>
      {onDrag && (
        <div
          className="fwc-bar-dragger"
          onPointerDown={(ev) => {
            ev.currentTarget.setPointerCapture(ev.pointerId);
            dragTo(ev);
          }}
          onPointerMove={(ev) => {
            if (ev.currentTarget.hasPointerCapture(ev.pointerId)) dragTo(ev);
          }}
        />
      )}
    </div>
  );
}

export default Bar;
