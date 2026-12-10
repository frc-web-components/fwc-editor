import { useMemo } from 'react';
import { Icon } from './Icon.js';
import { useNTTree } from './ntTree.js';
import { cx, num, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-basic-fms-info {
  text-align: center;
  font-size: 15px;
  display: inline-flex;
  width: auto;
  flex-direction: column;
  justify-content: center;
  font-family: sans-serif;
  color: var(--frc-basic-fms-info-text-color, currentColor);
}
.fwc-basic-fms-info p {
  margin: 5px 0;
}
.fwc-basic-fms-info p:first-child {
  margin-top: 0;
}
.fwc-basic-fms-info p:last-child {
  margin: 0;
}
.fwc-basic-fms-info-info {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
`;

const ENABLED_FLAG = 0x01;
const AUTO_FLAG = 0x02;
const TEST_FLAG = 0x04;
const EMERGENCY_STOP_FLAG = 0x08;
const FMS_ATTACHED_FLAG = 0x10;
const DS_ATTACHED_FLAG = 0x20;

const MATCH_TYPES = ['Unknown', 'Practice', 'Qualification', 'Elimination'];

/** Robot state from the bits of WPILib's FMSControlData word. */
export function decodeFmsControlData(fmsControlData: number) {
  return {
    enabled: !!(fmsControlData & ENABLED_FLAG),
    auto: !!(fmsControlData & AUTO_FLAG),
    test: !!(fmsControlData & TEST_FLAG),
    emergencyStopped: !!(fmsControlData & EMERGENCY_STOP_FLAG),
    fmsAttached: !!(fmsControlData & FMS_ATTACHED_FLAG),
    dsAttached: !!(fmsControlData & DS_ATTACHED_FLAG),
  };
}

export interface BasicFmsInfoProps extends StyleProps {
  /** 0 unknown, 1 practice, 2 qualification, 3 elimination. */
  matchType?: number;
  /** The match number. */
  matchNumber?: number;
  /** The event's name. */
  eventName?: string;
  /** WPILib's FMSControlData word: whether the robot is enabled, its mode and what's connected. */
  fmsControlData?: number;
}

/** The match, whether the FMS and Driver Station are connected, and the robot's mode. */
export function BasicFmsInfo({ matchType = 0, matchNumber = 0, eventName = '', fmsControlData = 0, className, style }: BasicFmsInfoProps) {
  useStyles('basic-fms-info', css);
  const state = decodeFmsControlData(num(fmsControlData));
  let robotState = 'Disabled';
  if (state.enabled) {
    if (state.test) robotState = 'Test';
    else if (state.auto) robotState = 'Autonomous';
    else robotState = 'Teleoperated';
  }

  const status = (ok: boolean, okText: string, notOkText: string) => (
    <span className="fwc-basic-fms-info-info">
      <Icon icon={ok ? 'check' : 'close'} color={ok ? 'green' : 'red'} />
      {ok ? okText : notOkText}
    </span>
  );

  return (
    <div className={cx('fwc-basic-fms-info', className)} style={style}>
      <p>
        <strong>
          <span>{eventName}</span> <span>{MATCH_TYPES[matchType] ?? MATCH_TYPES[0]}</span> <span>match {matchNumber}</span>
        </strong>
      </p>
      <p style={{ marginBottom: 7, fontWeight: 'normal' }}>
        <span style={{ marginRight: 5 }}>{status(state.fmsAttached, 'FMS connected', 'FMS disconnected')}</span>
        <span>{status(state.dsAttached, 'DriverStation connected', 'DriverStation disconnected')}</span>
      </p>
      <p style={{ fontWeight: 'normal' }}>Robot state: {robotState}</p>
    </div>
  );
}

export default BasicFmsInfo;

/** The FMSInfo table WPILib's DriverStation class publishes. */
export interface FmsInfo {
  eventName: string;
  fmsControlData: number;
  gameSpecificMessage: string;
  isRedAlliance: boolean;
  matchNumber: number;
  matchType: number;
  replayNumber: number;
  stationNumber: number;
}

const fmsInfoNtKeyPropertyMap: Record<string, keyof FmsInfo> = {
  EventName: 'eventName',
  FMSControlData: 'fmsControlData',
  GameSpecificMessage: 'gameSpecificMessage',
  IsRedAlliance: 'isRedAlliance',
  MatchNumber: 'matchNumber',
  MatchType: 'matchType',
  ReplayNumber: 'replayNumber',
  StationNumber: 'stationNumber',
};

const DEFAULT_FMS_INFO: FmsInfo = {
  eventName: '',
  fmsControlData: 0,
  gameSpecificMessage: '',
  isRedAlliance: false,
  matchNumber: 0,
  matchType: 0,
  replayNumber: 0,
  stationNumber: 0,
};

/**
 * Reads an FMSInfo table, such as "/FMSInfo", from NetworkTables. Spread the result
 * into <BasicFmsInfo>.
 */
export function useFmsInfo(key: string): FmsInfo {
  const tree = useNTTree(key);
  return useMemo(() => {
    const info = { ...DEFAULT_FMS_INFO } as Record<keyof FmsInfo, unknown>;
    if (tree.children['.type']?.value === 'FMSInfo') {
      for (const [ntKey, property] of Object.entries(fmsInfoNtKeyPropertyMap)) {
        const node = tree.children[ntKey];
        if (node?.hasValue) info[property] = node.value;
      }
    }
    return info as FmsInfo;
  }, [tree]);
}
