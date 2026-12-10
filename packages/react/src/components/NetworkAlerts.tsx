// Based on https://github.com/Mechanical-Advantage/NetworkAlerts
import { Icon } from './Icon.js';
import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-network-alerts {
  font-family: sans-serif;
  display: inline-block;
  width: 300px;
  height: auto;
  box-sizing: border-box;
  color: var(--frc-network-alerts-text-color, currentColor);
}
.fwc-network-alerts-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}
.fwc-network-alerts header {
  background: var(--frc-network-alerts-header-color, lightblue);
  color: var(--frc-network-alerts-text-color, black);
  padding: 10px 0;
  text-align: center;
  font-weight: bold;
}
.fwc-network-alerts-list {
  padding: 8px 5px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 9px;
  flex: 1;
  overflow-y: auto;
}
.fwc-network-alerts-alert {
  display: flex;
  align-items: center;
  gap: 9px;
}
.fwc-network-alerts-alert > .fwc-icon {
  flex: none;
}
.fwc-network-alerts-alert label {
  flex: 1;
}
`;

export type AlertLevel = 'error' | 'warning' | 'info';

const WARNING_ICON =
  'm40-120 440-760 440 760H40Zm138-80h604L480-720 178-200Zm302-40q17 0 28.5-11.5T520-280q0-17-11.5-28.5T480-320q-17 0-28.5 11.5T440-280q0 17 11.5 28.5T480-240Zm-40-120h80v-200h-80v200Zm40-100Z';
const ERROR_ICON =
  'M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z';
const INFO_ICON =
  'M440-280h80v-240h-80v240Zm40-320q17 0 28.5-11.5T520-640q0-17-11.5-28.5T480-680q-17 0-28.5 11.5T440-640q0 17 11.5 28.5T480-600Zm0 520q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z';

export interface NetworkAlertsProps extends StyleProps {
  /** Error messages, shown first. */
  errors?: readonly string[];
  /** Warning messages. */
  warnings?: readonly string[];
  /** Info messages. */
  infos?: readonly string[];
  /** The lowest level shown: "warning" hides infos, "error" hides warnings and infos. */
  level?: AlertLevel;
  /** Hide the "Alerts" header. */
  hideTitle?: boolean;
}

/** A list of alerts, such as the ones WPILib's Alert class publishes. */
export function NetworkAlerts({
  errors = [],
  warnings = [],
  infos = [],
  level = 'info',
  hideTitle = false,
  className,
  style,
}: NetworkAlertsProps) {
  useStyles('network-alerts', css);
  const alert = (kind: string, text: string, index: number, color: string, path: string) => (
    <div key={`${kind}-${index}`} className="fwc-network-alerts-alert">
      <Icon color={color} svgPath={path} viewBox="0 -960 960 960" />
      <label>{text}</label>
    </div>
  );

  return (
    <div className={cx('fwc-network-alerts', className)} style={style}>
      <div className="fwc-network-alerts-container">
        {!hideTitle && <header>Alerts</header>}
        <div className="fwc-network-alerts-list">
          {errors.map((text, i) => alert('error', text, i, 'red', ERROR_ICON))}
          {level !== 'error' && warnings.map((text, i) => alert('warning', text, i, 'yellow', WARNING_ICON))}
          {level === 'info' && infos.map((text, i) => alert('info', text, i, 'green', INFO_ICON))}
        </div>
      </div>
    </div>
  );
}

export default NetworkAlerts;
