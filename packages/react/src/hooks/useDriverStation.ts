// What the Driver Station and the field tell the robot: the match, the alliance, and
// whether the robot is enabled. WPILib publishes it without any robot code, in /FMSInfo up
// to 2026 and in /DriverStation from 2027.

import { useMemo } from 'react';
import useNt4Store from '../store/useNt4Store.js';
import { tableKey } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { bool, isRecord, num, str } from './values.js';

const ENABLED_FLAG = 0x01;
const AUTO_FLAG = 0x02;
const TEST_FLAG = 0x04;
const EMERGENCY_STOP_FLAG = 0x08;
const FMS_ATTACHED_FLAG = 0x10;
const DS_ATTACHED_FLAG = 0x20;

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

/** The FMSControlData word that says the same as WPILib 2027's ControlWord struct. */
function encodeControlWord(word: Record<string, unknown>): number {
  return (
    (word.enabled ? ENABLED_FLAG : 0) |
    (word.robotMode === 'autonomous' ? AUTO_FLAG : 0) |
    (word.robotMode === 'utility' ? TEST_FLAG : 0) |
    (word.eStop ? EMERGENCY_STOP_FLAG : 0) |
    (word.fmsAttached ? FMS_ATTACHED_FLAG : 0) |
    (word.dsAttached ? DS_ATTACHED_FLAG : 0)
  );
}

/** The match and the robot's mode, in the form of WPILib 2026's FMSInfo table. */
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

function readFmsInfo(topics: Record<string, unknown>): FmsInfo {
  return {
    eventName: str(topics.EventName),
    fmsControlData: isRecord(topics.ControlWord) ? encodeControlWord(topics.ControlWord) : num(topics.FMSControlData),
    gameSpecificMessage: str(topics.GameData ?? topics.GameSpecificMessage),
    isRedAlliance: bool(topics.IsRedAlliance),
    matchNumber: num(topics.MatchNumber),
    matchType: num(topics.MatchType),
    replayNumber: num(topics.ReplayNumber),
    stationNumber: num(topics.StationNumber),
  };
}

/** The topics of the table at `key` or, without one, of whichever table the robot publishes. */
function useDriverStationTopics(key?: string): Record<string, unknown> {
  const published = useNt4Store((s) => ('/DriverStation/.type' in s.topics ? '/DriverStation' : '/FMSInfo'));
  return useNTSubtree(key ? tableKey(key) : published);
}

/**
 * The match and the robot's mode, for `<BasicFmsInfo {...info} />`. Reads the table WPILib
 * publishes, or another with the same topics. For a component of your own,
 * useDriverStation has the same data in a form that's easier to use.
 */
export function useFmsInfo(key?: string): FmsInfo {
  const topics = useDriverStationTopics(key);
  return useMemo(() => readFmsInfo(topics), [topics]);
}

export type MatchType = 'none' | 'practice' | 'qualification' | 'elimination';

const MATCH_TYPES: readonly MatchType[] = ['none', 'practice', 'qualification', 'elimination'];

export interface DriverStationState {
  /** Whether the robot has published it. */
  exists: boolean;
  enabled: boolean;
  /** The mode the robot is in or, while it's disabled, would be enabled in. WPILib 2027 calls "test" utility. */
  mode: 'autonomous' | 'teleoperated' | 'test';
  emergencyStopped: boolean;
  /** Whether a Driver Station is connected to the robot. */
  dsAttached: boolean;
  /** Whether the field is connected, as it is in a match. */
  fmsAttached: boolean;
  /** Undefined when it isn't known. WPILib 2026 says red then. */
  alliance?: 'red' | 'blue';
  /** The driver station's number, from 1 to 3. */
  station?: number;
  eventName: string;
  matchType: MatchType;
  matchNumber: number;
  /** How many times the match has been replayed. */
  replayNumber: number;
  /** The game's message for the alliance, such as which side to score on. */
  gameData: string;
  /** The name of the selected op mode, in WPILib 2027. */
  opMode: string;
}

/**
 * The match, the alliance, and whether the robot is enabled, as the Driver Station and the
 * field report them. WPILib publishes it by itself, so there's nothing to add to robot code.
 *
 * ```tsx
 * const { enabled, mode, alliance } = useDriverStation();
 * ```
 *
 * The time left in the match isn't part of it: publish DriverStation.getMatchTime() for that.
 */
export function useDriverStation(): DriverStationState {
  const topics = useDriverStationTopics();
  return useMemo(() => {
    const info = readFmsInfo(topics);
    const { enabled, auto, test, emergencyStopped, dsAttached, fmsAttached } = decodeFmsControlData(info.fmsControlData);
    const exists = topics.IsRedAlliance !== undefined;
    // 2027 also has the alliance and station as one number, which is 0 when it's not known.
    const known = exists && topics.AllianceStationID !== 0;
    return {
      exists,
      enabled,
      mode: auto ? 'autonomous' : test ? 'test' : 'teleoperated',
      emergencyStopped,
      dsAttached,
      fmsAttached,
      alliance: known ? (info.isRedAlliance ? 'red' : 'blue') : undefined,
      station: known ? info.stationNumber : undefined,
      eventName: info.eventName,
      matchType: MATCH_TYPES[info.matchType] ?? 'none',
      matchNumber: info.matchNumber,
      replayNumber: info.replayNumber,
      gameData: info.gameSpecificMessage,
      opMode: str(topics.OpMode),
    };
  }, [topics]);
}
