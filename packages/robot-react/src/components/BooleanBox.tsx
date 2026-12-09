import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-boolean-box {
  display: inline-block;
  width: 80px;
  height: 80px;
  padding: 5px;
  box-sizing: border-box;
}
.fwc-boolean-box-box {
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-content: center;
  flex-wrap: wrap;
  text-align: center;
}
`;

export interface BooleanBoxProps extends StyleProps {
  /** Which color to show. */
  value?: boolean;
  /** The color when the value is true. */
  trueColor?: string;
  /** The color when the value is false. */
  falseColor?: string;
  /** Text in the box. */
  label?: string;
}

/** A box that's one color when its value is true and another when it's false. */
export function BooleanBox({
  value = false,
  trueColor = '#00ff00',
  falseColor = '#ff0000',
  label = '',
  className,
  style,
}: BooleanBoxProps) {
  useStyles('boolean-box', css);
  const background = value ? trueColor || '#00ff00' : falseColor || '#ff0000';
  return (
    <div className={cx('fwc-boolean-box', className)} style={style}>
      <div className="fwc-boolean-box-box" style={{ backgroundColor: background }}>
        {label || ' '}
      </div>
    </div>
  );
}

export default BooleanBox;
