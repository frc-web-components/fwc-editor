import { useEffect, useRef } from 'react';
import { Axis } from './Axis.js';
import { cx, num, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-number-slider {
  display: inline-block;
  height: 50px;
  width: 300px;
}
.fwc-number-slider-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 15px;
}
.fwc-number-slider input {
  width: 100%;
}
`;

export interface NumberSliderProps extends StyleProps {
  /** The slider's value. */
  value?: number;
  /** The value at the left end. */
  min?: number;
  /** The value at the right end. */
  max?: number;
  /** How far the value moves in one step. */
  blockIncrement?: number;
  /** Called with the new value when the slider is released. */
  onChange?: (value: number) => void;
}

/** A slider for picking a number, with an axis underneath. */
export function NumberSlider({ value = 0, min = -1, max = 1, blockIncrement = 0.05, onChange, className, style }: NumberSliderProps) {
  useStyles('number-slider', css);
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const [current, setCurrent] = useSyncedState(Math.max(lo, Math.min(num(value), hi)));
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // React's onChange fires on every move. The value is sent on the native change
  // event instead, when the slider is let go, so a drag doesn't flood the robot.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return undefined;
    const commit = () => onChangeRef.current?.(parseFloat(input.value));
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  }, []);

  return (
    <div className={cx('fwc-number-slider', className)} style={style}>
      <div className="fwc-number-slider-container">
        <input
          ref={inputRef}
          type="range"
          value={current}
          min={lo}
          max={hi}
          step={blockIncrement}
          onChange={(ev) => setCurrent(parseFloat(ev.target.value))}
        />
        <Axis ticks={5} min={lo} max={hi} />
      </div>
    </div>
  );
}

export default NumberSlider;
