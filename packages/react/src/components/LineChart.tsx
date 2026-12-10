import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { cx, formatTick, niceTicks, num, useAnimationFrame, useElementSize, useRegistry, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-line-chart {
  display: inline-block;
  width: 700px;
  height: 400px;
  color: var(--frc-line-chart-text-color, currentColor);
}
.fwc-line-chart-and-header {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.fwc-line-chart-and-header > header {
  font-size: 18px;
  font-family: sans-serif;
  margin: 3px 0;
}
.fwc-line-chart-and-legend {
  flex: 1;
  width: 100%;
  position: relative;
  min-height: 0;
}
.fwc-line-chart-legend {
  display: flex;
  z-index: 100;
}
.fwc-line-chart-legend.fwc-outside {
  position: relative;
}
.fwc-line-chart-legend.fwc-inside {
  position: absolute;
}
.fwc-line-chart-legend.fwc-horizontal {
  flex-direction: row;
}
.fwc-line-chart-legend.fwc-vertical {
  flex-direction: column;
}
.fwc-line-chart-legend-item {
  display: flex;
  flex-wrap: nowrap;
  gap: 5px;
  align-items: center;
  padding: 5px;
}
.fwc-line-chart-legend-box {
  width: 15px;
  height: 15px;
}
.fwc-line-chart-legend-label {
  font-family: sans-serif;
  font-size: 15px;
}
.fwc-line-chart-container {
  position: relative;
  min-width: 0;
  min-height: 0;
}
.fwc-line-chart-container > svg {
  position: absolute;
  overflow: visible;
}
.fwc-line-chart-line {
  fill: none;
  stroke-width: 1.5px;
}
.fwc-line-chart-border {
  fill: none;
  stroke-width: 1;
  stroke: var(--frc-line-chart-border-color, currentColor);
}
.fwc-line-chart-grid line {
  stroke: var(--frc-line-chart-grid-color, rgba(127, 127, 127, 0.15));
}
.fwc-line-chart-axis {
  font-size: 10px;
  font-family: sans-serif;
}
.fwc-line-chart-axis-y {
  font-family: monospace;
}
.fwc-line-chart-axis path,
.fwc-line-chart-axis line {
  fill: none;
  stroke: currentColor;
}
.fwc-line-chart-axis text {
  fill: currentColor;
}
`;

// d3's schemeSet2.
const COLORS = ['#66c2a5', '#fc8d62', '#8da0cb', '#e78ac3', '#a6d854', '#ffd92f', '#e5c494', '#b3b3b3'];
const MARGIN = { top: 0, right: 40, bottom: 20, left: 40 };

export interface LineChartDataProps {
  /** The value to plot. It's sampled every frame. */
  value?: number;
  /** The line's color. Defaults to one from a palette, by the line's position. */
  color?: string;
  /** Don't draw the line. */
  hide?: boolean;
  /** Which LineChartAxis the line uses, counting from 0. */
  yAxis?: number;
  /** The name in the legend. Defaults to "Data" and the line's position. */
  displayName?: string;
}

export interface LineChartAxisProps {
  /** The lowest value on the axis, unless the data goes lower and `lockMin` isn't set. */
  min?: number;
  /** The highest value on the axis, unless the data goes higher and `lockMax` isn't set. */
  max?: number;
  /** Keep `min` even if the data goes below it. */
  lockMin?: boolean;
  /** Keep `max` even if the data goes above it. */
  lockMax?: boolean;
  /** Put higher values lower. */
  invert?: boolean;
  /** Which side of the chart the axis is on. */
  side?: 'left' | 'right';
  /** Don't draw horizontal grid lines for this axis. */
  hideGridLines?: boolean;
  /** Hide the axis and the lines that use it. */
  hide?: boolean;
}

export type ChartLegendPosition = 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se';
export type ChartLegendDirection = 'horizontal' | 'vertical';

export interface LineChartLegendProps {
  /** Where the legend is, by compass direction. */
  position?: ChartLegendPosition;
  /** Lay the items out in a row or a column. */
  direction?: ChartLegendDirection;
  /** Hide the legend. */
  hide?: boolean;
  /** Draw the legend over the chart instead of beside it. */
  inside?: boolean;
}

type Ref<T> = { current: T };

interface ChartRegistry {
  data: (id: string, entry: Ref<LineChartDataProps>) => () => void;
  axis: (id: string, entry: Ref<LineChartAxisProps>) => () => void;
  legend: (id: string, entry: Ref<LineChartLegendProps>) => () => void;
}

const ChartContext = createContext<ChartRegistry | null>(null);

function useChartPart<K extends keyof ChartRegistry>(kind: K, props: Parameters<ChartRegistry[K]>[1]['current']) {
  const registry = useContext(ChartContext);
  const id = useId();
  const ref = useRef(props);
  ref.current = props;
  useEffect(() => (registry?.[kind] as ((id: string, entry: Ref<typeof props>) => () => void) | undefined)?.(id, ref), [registry, kind, id]);
}

/** A line on a LineChart. */
export function LineChartData(props: LineChartDataProps) {
  useChartPart('data', props);
  return null;
}

/** A y axis for a LineChart. Lines pick one by position with their `yAxis`. */
export function LineChartAxis(props: LineChartAxisProps) {
  useChartPart('axis', props);
  return null;
}

/** Where a LineChart's legend goes and how it's laid out. */
export function LineChartLegend(props: LineChartLegendProps) {
  useChartPart('legend', props);
  return null;
}

interface Datum {
  timeMs: number;
  value: number;
}

interface Series {
  data: Datum[];
  color: string;
  hide: boolean;
  yAxis: number;
  displayName: string;
}

interface Scale {
  axis: Required<LineChartAxisProps>;
  min: number;
  max: number;
  toY: (value: number) => number;
}

function yScale(height: number, series: Series[], axis: Required<LineChartAxisProps>): Scale {
  let { min, max } = axis;
  for (const s of series) {
    for (const { value } of s.data) {
      if (!axis.lockMin) min = Math.min(min, value);
      if (!axis.lockMax) max = Math.max(max, value);
    }
  }
  const span = max - min || 1;
  const toY = (value: number) => (axis.invert ? ((value - min) / span) * height : height - ((value - min) / span) * height);
  return { axis, min, max, toY };
}

function YAxis({ scale, x, gridWidth }: { scale: Scale; x: number; gridWidth: number }) {
  const left = scale.axis.side === 'left';
  const k = left ? -1 : 1;
  const ticks = niceTicks(scale.min, scale.max, 10);
  const [y0, y1] = [scale.toY(scale.min), scale.toY(scale.max)];
  return (
    <>
      <g className="fwc-line-chart-axis fwc-line-chart-axis-y" transform={`translate(${x}, 0)`} textAnchor={left ? 'end' : 'start'}>
        <path d={`M${k * 6},${y0}H0V${y1}H${k * 6}`} />
        {ticks.map((tick) => (
          <g key={tick} transform={`translate(0,${scale.toY(tick)})`}>
            <line x2={k * 6} />
            <text x={k * 9} dy="0.32em">
              {formatTick(tick, ticks)}
            </text>
          </g>
        ))}
      </g>
      {!scale.axis.hideGridLines && (
        <g className="fwc-line-chart-grid">
          {ticks.map((tick) => (
            <line key={tick} x1={0} x2={gridWidth} y1={scale.toY(tick)} y2={scale.toY(tick)} />
          ))}
        </g>
      )}
    </>
  );
}

const AXIS_DEFAULTS: Required<LineChartAxisProps> = {
  min: -1,
  max: 1,
  lockMin: false,
  lockMax: false,
  invert: false,
  side: 'left',
  hideGridLines: false,
  hide: false,
};

export interface LineChartProps extends StyleProps {
  /** How many seconds of data to show. */
  viewTime?: number;
  /** A title above the chart. */
  chartTitle?: string;
  /** The chart's lines, axes and legend: LineChartData, LineChartAxis and LineChartLegend. */
  children?: ReactNode;
}

/** A chart of values over time, sampled every frame. */
export function LineChart({ viewTime = 10, chartTitle = '', children, className, style }: LineChartProps) {
  useStyles('line-chart', css);
  const clipId = `${useId().replace(/:/g, '')}-clip`;
  const data = useRegistry<Ref<LineChartDataProps>>();
  const axes = useRegistry<Ref<LineChartAxisProps>>();
  const legends = useRegistry<Ref<LineChartLegendProps>>();
  const [registry] = useState<ChartRegistry>(() => ({ data: data.register, axis: axes.register, legend: legends.register }));
  const [containerRef, box] = useElementSize<HTMLDivElement>();
  const startTime = useRef(Date.now());
  const history = useRef(new Map<string, Datum[]>());
  const [elapsedMs, setElapsedMs] = useState(0);
  const viewMs = Math.round(num(viewTime, 10) * 1000);

  useAnimationFrame(() => {
    const elapsed = Date.now() - startTime.current;
    const next = new Map<string, Datum[]>();
    for (const [id, entry] of data.entries.current) {
      const points = history.current.get(id) ?? [];
      points.push({ value: num(entry.current.value), timeMs: elapsed });
      // Drop points older than the view, keeping one so the line reaches the left edge.
      const firstVisible = points.findIndex(({ timeMs }) => elapsed - timeMs < viewMs);
      next.set(id, firstVisible > 1 ? points.slice(firstVisible - 1) : points);
    }
    history.current = next;
    setElapsedMs(elapsed);
  });

  const series: Series[] = [...data.entries.current].map(([id, entry], index) => ({
    data: history.current.get(id) ?? [],
    color: entry.current.color || COLORS[index % COLORS.length],
    hide: entry.current.hide ?? false,
    yAxis: entry.current.yAxis ?? 0,
    displayName: entry.current.displayName || `Data ${index}`,
  }));

  const legendEntry = [...legends.entries.current.values()][0]?.current;
  const legend = {
    direction: legendEntry?.direction ?? 'horizontal',
    position: legendEntry?.position ?? 'n',
    inside: legendEntry?.inside ?? false,
    hide: legendEntry?.hide ?? false,
  };

  const width = Math.max(0, box.width - MARGIN.left - MARGIN.right);
  const height = Math.max(0, box.height - MARGIN.top - MARGIN.bottom);

  const axisProps = [...axes.entries.current.values()].map((entry) => ({ ...AXIS_DEFAULTS, ...stripUndefined(entry.current) }));
  const scales = (axisProps.length > 0 ? axisProps : [AXIS_DEFAULTS]).map((axis, index) =>
    yScale(height, series.filter((s) => s.yAxis === index), axis),
  );

  // The x axis, in seconds since the chart started.
  const xMin = elapsedMs - viewMs;
  const toX = (timeMs: number) => ((timeMs - xMin) / (viewMs || 1)) * width;
  const xTicks = niceTicks(xMin / 1000, elapsedMs / 1000, 10);

  // Legend layout.
  const { position, direction, inside } = legend;
  const isRowLayout = position === 'w' || position === 'e' || (['ne', 'nw', 'se', 'sw'].includes(position) && direction === 'vertical');
  const isReverse = (isRowLayout && ['ne', 'e', 'se'].includes(position)) || (!isRowLayout && ['sw', 's', 'se'].includes(position));
  let alignSelf = direction === 'vertical' ? 'flex-end' : 'flex-start';
  if (['n', 's', 'e', 'w'].includes(position)) alignSelf = 'center';
  else if (position === 'nw') alignSelf = 'flex-start';
  else if (position === 'se') alignSelf = 'flex-end';
  else if (position === 'ne') alignSelf = direction === 'horizontal' ? 'flex-end' : 'flex-start';

  const legendStyle: CSSProperties = { alignSelf: alignSelf as CSSProperties['alignSelf'] };
  if (inside) {
    legendStyle.alignItems = 'center';
    if (position.includes('n')) legendStyle.top = MARGIN.top;
    else if (position.includes('s')) legendStyle.bottom = MARGIN.bottom;
    if (position.includes('w')) legendStyle.left = MARGIN.left;
    else if (position.includes('e')) legendStyle.right = MARGIN.right;
    if (['n', 's', 'e', 'w'].includes(position)) legendStyle.justifyContent = 'center';
    if (['n', 's'].includes(position)) Object.assign(legendStyle, { left: 0, right: 0 });
    if (['e', 'w'].includes(position)) Object.assign(legendStyle, { top: 0, bottom: 0 });
  }

  const visibleScales = scales.map((scale, index) => ({ scale, index })).filter(({ scale }) => !scale.axis.hide);
  const leftScales = visibleScales.filter(({ scale }) => scale.axis.side === 'left');
  const rightScales = visibleScales.filter(({ scale }) => scale.axis.side === 'right');

  return (
    <div className={cx('fwc-line-chart', className)} style={style}>
      <ChartContext.Provider value={registry}>{children}</ChartContext.Provider>
      <div className="fwc-line-chart-and-header">
        {chartTitle && <header>{chartTitle}</header>}
        <div
          className="fwc-line-chart-and-legend"
          style={{ display: inside ? 'block' : 'flex', flexDirection: `${isRowLayout ? 'row' : 'column'}${isReverse ? '-reverse' : ''}` as CSSProperties['flexDirection'] }}
        >
          {!legend.hide && (
            <div className={cx('fwc-line-chart-legend', inside ? 'fwc-inside' : 'fwc-outside', direction === 'horizontal' ? 'fwc-horizontal' : 'fwc-vertical')} style={legendStyle}>
              {series.map(({ color, displayName }, i) => (
                <div key={i} className="fwc-line-chart-legend-item">
                  <div className="fwc-line-chart-legend-box" style={{ background: color }} />
                  <span className="fwc-line-chart-legend-label">{displayName}</span>
                </div>
              ))}
            </div>
          )}
          <div ref={containerRef} className="fwc-line-chart-container" style={inside ? { width: '100%', height: '100%' } : { flex: 1 }}>
            <svg width={box.width} height={box.height}>
              <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
                <defs>
                  <clipPath id={clipId}>
                    <rect width={width} height={height} />
                  </clipPath>
                </defs>
                <g className="fwc-line-chart-axis" transform={`translate(0,${height})`} textAnchor="middle">
                  <path d={`M0,6V0H${width}V6`} />
                  {xTicks.map((tick) => (
                    <g key={tick} transform={`translate(${toX(tick * 1000)},0)`}>
                      <line y2={6} />
                      <text y={9} dy="0.71em">
                        {String(tick)}
                      </text>
                    </g>
                  ))}
                </g>
                <g className="fwc-line-chart-grid">
                  {xTicks.map((tick) => (
                    <line key={tick} x1={toX(tick * 1000)} x2={toX(tick * 1000)} y1={0} y2={height} />
                  ))}
                </g>
                {leftScales.map(({ scale, index }, i) => (
                  <YAxis key={index} scale={scale} x={-i * 25} gridWidth={width} />
                ))}
                {rightScales.map(({ scale, index }, i) => (
                  <YAxis key={index} scale={scale} x={width + i * 25} gridWidth={width} />
                ))}
                <rect className="fwc-line-chart-border" width={width} height={height} />
                {series.map((s, i) => {
                  const scale = scales[s.yAxis];
                  if (s.hide || !scale || scale.axis.hide || s.data.length === 0) return null;
                  const d = `M${s.data.map((p) => `${toX(p.timeMs).toFixed(3)},${scale.toY(p.value).toFixed(3)}`).join('L')}`;
                  return (
                    <g key={i} clipPath={`url(#${clipId})`}>
                      <path className="fwc-line-chart-line" stroke={s.color} d={d} />
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export default LineChart;
