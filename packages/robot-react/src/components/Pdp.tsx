import type { ReactNode } from 'react';
import { NumberBar, VoltageView } from './NumberBar.js';
import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-pdp {
  display: inline-block;
  width: 350px;
  margin: 5px;
  color: var(--frc-label-text-color, currentColor);
  font-family: sans-serif;
  font-size: 16px;
}
.fwc-pdp-channels {
  display: grid;
  grid-auto-flow: column;
  grid-template-columns: min-content 1fr min-content 1fr;
  grid-template-rows: repeat(8, auto);
  width: 100%;
  height: auto;
  align-items: center;
  gap: 3px;
}
.fwc-pdp .fwc-number-bar {
  width: auto;
}
.fwc-pdp-channel-label {
  padding-left: 5px;
  text-align: right;
  white-space: nowrap;
}
.fwc-pdp-totals {
  margin-top: 5px;
  display: grid;
  grid-auto-flow: column;
  grid-template-columns: min-content auto;
  grid-template-rows: auto auto;
  column-gap: 10px;
  width: 100%;
  height: auto;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}
`;

const range = (start: number, end: number) => Array.from({ length: end - start }, (_, i) => start + i);

export interface PdpProps extends StyleProps {
  /** Input voltage. */
  voltage?: number;
  /** Total current drawn, in amps. */
  totalCurrent?: number;
  /** Current on each of the 16 channels, in amps. */
  channels?: readonly number[];
  /** Labels for the channels, in place of "Ch. 0", "Ch. 1", and so on. */
  channelLabels?: readonly ReactNode[];
  /** Label for the voltage. */
  voltageLabel?: ReactNode;
  /** Label for the total current. */
  totalCurrentLabel?: ReactNode;
}

/** A power distribution panel: the current on each channel, the voltage and the total current. */
export function Pdp({
  voltage = 0,
  totalCurrent = 0,
  channels = [],
  channelLabels = [],
  voltageLabel = 'Voltage',
  totalCurrentLabel = 'Total Current',
  className,
  style,
}: PdpProps) {
  useStyles('pdp', css);
  const label = (n: number) => (
    <label key={`label${n}`} className="fwc-pdp-channel-label">
      {channelLabels[n] ?? `Ch. ${n}`}
    </label>
  );
  const bar = (n: number) => (
    <NumberBar key={`bar${n}`} value={channels[n] ?? 0} min={0} max={40} numTickMarks={0} unit="A" />
  );

  return (
    <div className={cx('fwc-pdp', className)} style={style}>
      <div className="fwc-pdp-channels">
        {range(0, 8).map(label)}
        {range(0, 8).map(bar)}
        {range(8, 16).map(label)}
        {range(8, 16).map(bar)}
      </div>
      <div className="fwc-pdp-totals">
        <label>{voltageLabel}</label>
        <label>{totalCurrentLabel}</label>
        <VoltageView value={voltage} min={0} max={15} numTickMarks={0} />
        <NumberBar value={totalCurrent} min={0} max={500} numTickMarks={0} unit="A" />
      </div>
    </div>
  );
}

export default Pdp;
