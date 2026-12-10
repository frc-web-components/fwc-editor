import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-encoder {
  display: inline-grid;
  grid-template-columns: min-content auto;
  grid-template-rows: 50% 50%;
  column-gap: 15px;
  row-gap: 5px;
  align-items: center;
  width: 250px;
  font-family: sans-serif;
}
.fwc-encoder label {
  font-weight: bold;
  text-align: right;
  color: var(--frc-encoder-label-color, currentColor);
}
.fwc-encoder span {
  width: 100%;
  min-width: 50px;
  display: inline-block;
  padding: 5px;
  border: 1px dashed;
  border-color: var(--frc-encoder-value-color, #666);
  color: var(--frc-encoder-value-color, #666);
  border-radius: 3px;
  box-sizing: border-box;
}
`;

export interface EncoderProps extends StyleProps {
  /** Distance traveled. */
  distance?: number;
  /** Current speed. */
  speed?: number;
}

/** An encoder's distance and speed. */
export function Encoder({ distance = 0, speed = 0, className, style }: EncoderProps) {
  useStyles('encoder', css);
  return (
    <div className={cx('fwc-encoder', className)} style={style}>
      <label>Distance</label>
      <span>{distance}</span>
      <label>Speed</label>
      <span>{speed}</span>
    </div>
  );
}

export default Encoder;
