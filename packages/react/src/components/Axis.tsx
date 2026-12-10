import { cx, num, measureText, useElementSize, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-axis {
  display: inline-block;
  position: relative;
}
.fwc-axis-horizontal {
  width: 100%;
  height: 30px;
}
.fwc-axis-vertical {
  height: 100%;
}
.fwc-axis svg {
  overflow: visible;
  position: absolute;
  top: 0;
  left: 0;
}
.fwc-axis line {
  stroke: rgb(150, 150, 150);
  stroke-width: 2;
}
.fwc-axis text {
  font-weight: normal;
  font-size: 13px;
  fill: var(--frc-axis-text-color, currentColor);
}
`;

const FONT = '13px sans-serif';

export interface AxisProps extends StyleProps {
  /** Draw the axis top to bottom instead of left to right. */
  vertical?: boolean;
  /** The number of labeled ticks. */
  ticks?: number;
  /** The value at the first tick. */
  min?: number;
  /** The value at the last tick. */
  max?: number;
  /** Text after each label, such as "V". */
  unit?: string;
}

/** A ruler with evenly spaced, labeled ticks and three small ticks between each. */
export function Axis({ vertical = false, ticks = 5, min = -1, max = 1, unit = '', className, style }: AxisProps) {
  useStyles('axis', css);
  const [ref, size] = useElementSize<HTMLDivElement>();
  const length = vertical ? size.height : size.width;
  const tickCount = Math.max(0, Math.floor(num(ticks)));
  const spacing = length / Math.max(1, tickCount - 1);
  const label = (i: number) =>
    (num(min) + (i * (num(max) - num(min))) / Math.max(tickCount - 1, 1)).toFixed(2) + (unit ? ` ${unit}` : '');

  const elements: JSX.Element[] = [];
  let lastTickWithText = -Infinity;
  let textEnd = -Infinity;

  for (let i = 0; i < tickCount; i += 1) {
    const pos = i * spacing;
    if (vertical) {
      elements.push(<line key={`t${i}`} x1={0} y1={pos} x2={8} y2={pos} />);
      elements.push(
        <text key={`l${i}`} x={-3} y={pos + 4} textAnchor="end">
          {label(i)}
        </text>,
      );
    } else {
      elements.push(<line key={`t${i}`} x1={pos} y1={0} x2={pos} y2={8} />);
      // Skip labels that would overlap the previous one.
      const gap = (i - lastTickWithText) * spacing;
      const canBegin = lastTickWithText * spacing + gap * 0.4;
      if (textEnd < 0 || canBegin > textEnd) {
        const text = label(i);
        elements.push(
          <text key={`l${i}`} x={pos} y={25} textAnchor="middle">
            {text}
          </text>,
        );
        textEnd = pos + measureText(text, FONT) / 2;
        lastTickWithText = i;
      }
    }

    if (i < tickCount - 1) {
      for (let j = 1; j < 4; j += 1) {
        const minor = pos + (j * spacing) / 4;
        elements.push(
          vertical ? (
            <line key={`m${i}-${j}`} x1={4} y1={minor} x2={8} y2={minor} />
          ) : (
            <line key={`m${i}-${j}`} x1={minor} y1={0} x2={minor} y2={4} />
          ),
        );
      }
    }
  }

  return (
    <div ref={ref} className={cx('fwc-axis', vertical ? 'fwc-axis-vertical' : 'fwc-axis-horizontal', className)} style={style}>
      <svg width={vertical ? 30 : length} height={vertical ? length : 30}>
        {elements}
      </svg>
    </div>
  );
}

export default Axis;
