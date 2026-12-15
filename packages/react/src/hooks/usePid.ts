// WPILib's PIDController and ProfiledPIDController, for tuning them.
//
// WPILib 2026 publishes one with SmartDashboard.putData("Arm PID", controller). In 2027,
// Tunables.publish("Arm PID", controller) puts the values that can be changed under
// /Tunables, and Telemetry.log("Arm PID", controller) those and the measurement and error
// under /Telemetry, for looking at only. Use the hook twice, once with each key, for both.

import { useCallback, useMemo } from 'react';
import useNt4Store from '../store/useNt4Store.js';
import { tableKey, tune } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { isRecord, num, optionalNum } from './values.js';

/** Publishes the numbers that differ from the table's. */
function tuneNumbers(table: string, values: Record<string, number | undefined>) {
  const { topics } = useNt4Store.getState();
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || Number.isNaN(value)) continue;
    const key = `${table}/${name}`;
    if (topics[key]?.value !== value) tune(key, value, 'double');
  }
}

/** The values of a PIDController that can be changed. */
export interface PidValues {
  p: number;
  i: number;
  d: number;
  /** How close the measurement has to be for the integral term to add up. Infinity when it always does. */
  izone: number;
  setpoint: number;
}

export interface PidControllerState extends PidValues {
  /** Whether the robot has published the controller. */
  exists: boolean;
  /** The latest measurement. */
  measurement?: number;
  /** How far the measurement is from the setpoint. */
  error?: number;
  /** How fast the error is changing, per second. */
  errorDerivative?: number;
  /** The error added up over time, for the integral term. */
  totalError?: number;
  /** Sends the values given to the robot. The others stay as they are. */
  setValues: (values: Partial<PidValues>) => void;
}

/**
 * A WPILib PIDController, such as "/SmartDashboard/Arm PID" or "/Tunables/Arm PID".
 *
 * ```tsx
 * const pid = usePidController('/SmartDashboard/Arm PID');
 * <input type="number" value={pid.p} onChange={(ev) => pid.setValues({ p: ev.target.valueAsNumber })} />
 * ```
 *
 * For the PidController component: `<PidController {...pid} onChange={pid.setValues} />`.
 */
export function usePidController(key: string): PidControllerState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);
  const setValues = useCallback(
    ({ p, i, d, izone, setpoint }: Partial<PidValues>) => tuneNumbers(table, { p, i, d, izone, setpoint }),
    [table],
  );

  return useMemo(
    () => ({
      exists: topics.p !== undefined,
      p: num(topics.p),
      i: num(topics.i),
      d: num(topics.d),
      izone: num(topics.izone, Infinity),
      setpoint: num(topics.setpoint),
      measurement: optionalNum(topics.measurement),
      error: optionalNum(topics.error),
      errorDerivative: optionalNum(topics['error derivative']),
      totalError: optionalNum(topics['total error']),
      setValues,
    }),
    [topics, setValues],
  );
}

/** The values of a ProfiledPIDController that can be changed. */
export interface ProfiledPidValues {
  p: number;
  i: number;
  d: number;
  /** How close the measurement has to be for the integral term to add up. Infinity when it always does. */
  izone: number;
  /** The position to end up at. */
  goal: number;
  /** The fastest the profile goes. */
  maxVelocity: number;
  /** The fastest the profile speeds up and slows down. */
  maxAcceleration: number;
}

export interface ProfiledPidControllerState extends ProfiledPidValues {
  /** Whether the robot has published the controller. */
  exists: boolean;
  /** Sends the values given to the robot. The others stay as they are. */
  setValues: (values: Partial<ProfiledPidValues>) => void;
}

const CONSTRAINTS_TYPE = 'struct:TrapezoidProfileConstraints';

/**
 * A WPILib ProfiledPIDController, such as "/SmartDashboard/Elevator PID" or
 * "/Tunables/Elevator PID". For the ProfiledPidController component:
 * `<ProfiledPidController {...pid} onChange={pid.setValues} />`.
 */
export function useProfiledPidController(key: string): ProfiledPidControllerState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);

  // WPILib 2027 has the gains in a "controller" table and the constraints in one struct.
  // 2026 has each as a number.
  const setValues = useCallback(
    ({ p, i, d, izone, goal, maxVelocity, maxAcceleration }: Partial<ProfiledPidValues>) => {
      const published = useNt4Store.getState().topics;
      const gains = `${table}/controller/p` in published ? `${table}/controller` : table;
      tuneNumbers(gains, { p, i, d, izone });
      tuneNumbers(table, { goal });

      const constraints = published[`${table}/constraints`];
      if (!constraints) {
        tuneNumbers(table, { maxVelocity, maxAcceleration });
        return;
      }
      const old = isRecord(constraints.value) ? constraints.value : {};
      const next = {
        maxVelocity: num(maxVelocity, num(old.maxVelocity)),
        maxAcceleration: num(maxAcceleration, num(old.maxAcceleration)),
      };
      if (next.maxVelocity !== old.maxVelocity || next.maxAcceleration !== old.maxAcceleration) {
        tune(`${table}/constraints`, next, CONSTRAINTS_TYPE);
      }
    },
    [table],
  );

  return useMemo(() => {
    const gain = (name: string) => topics[`controller/${name}`] ?? topics[name];
    const constraints = isRecord(topics.constraints) ? topics.constraints : topics;
    return {
      exists: gain('p') !== undefined,
      p: num(gain('p')),
      i: num(gain('i')),
      d: num(gain('d')),
      izone: num(gain('izone'), Infinity),
      goal: num(topics.goal),
      maxVelocity: num(constraints.maxVelocity),
      maxAcceleration: num(constraints.maxAcceleration),
      setValues,
    };
  }, [topics, setValues]);
}
