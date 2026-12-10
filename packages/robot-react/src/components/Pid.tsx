import { useId } from 'react';
import { CommitInput } from './CommitInput.js';
import { cx, num, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-pid {
  display: inline-grid;
  grid-template-columns: min-content auto;
  column-gap: 10px;
  row-gap: 8px;
  align-items: center;
  width: 150px;
  height: auto;
  font-family: sans-serif;
  color: var(--frc-pid-controller-text-color, currentColor);
}
.fwc-pid label {
  font-weight: bold;
  text-align: right;
}
.fwc-pid input[type='number'] {
  width: 100%;
  min-width: 50px;
  display: inline-block;
  box-sizing: border-box;
  padding-left: 5px;
  border-radius: 3px;
  line-height: 36px;
  height: 36px;
  border: 1px solid var(--frc-pid-controller-input-border-color, rgba(127, 127, 127, 0.3));
  color: var(--frc-pid-controller-text-color, currentColor);
  background: var(--frc-pid-controller-input-background-color, transparent);
}
.fwc-pid input[type='checkbox'] {
  justify-self: right;
  margin: 0;
  width: 16px;
  height: 16px;
}
.fwc-pid label.fwc-pid-running {
  justify-self: left;
}
`;

/** The rows of number inputs the PID components share. */
function useGainRows<T extends { [K in keyof T]: number }>(values: T, onChange?: (values: T) => void) {
  const [current, setCurrent] = useSyncedState(values, JSON.stringify(values));
  const update = (patch: Partial<T>) => {
    const next = { ...current, ...patch };
    setCurrent(next);
    onChange?.(next);
  };
  const row = (key: keyof T & string, label: string) => (
    <>
      <label>{label}</label>
      <CommitInput
        type="number"
        aria-label={label}
        value={num(current[key])}
        onCommit={(text) => update({ [key]: parseFloat(text) } as Partial<T>)}
      />
    </>
  );
  return { current, update, row };
}

export interface PidControllerValues {
  p: number;
  i: number;
  d: number;
  setpoint: number;
}

export interface PidControllerProps extends StyleProps {
  /** Proportional gain. */
  p?: number;
  /** Integral gain. */
  i?: number;
  /** Derivative gain. */
  d?: number;
  /** The target. */
  setpoint?: number;
  /** Called with all four values when one is edited. */
  onChange?: (values: PidControllerValues) => void;
}

/** Inputs for a WPILib PIDController's gains and setpoint. */
export function PidController({ p = 0, i = 0, d = 0, setpoint = 0, onChange, className, style }: PidControllerProps) {
  useStyles('pid', css);
  const { row } = useGainRows<PidControllerValues>({ p, i, d, setpoint }, onChange);
  return (
    <div className={cx('fwc-pid', className)} style={style}>
      {row('p', 'P')}
      {row('i', 'I')}
      {row('d', 'D')}
      {row('setpoint', 'Setpoint')}
    </div>
  );
}

export interface ProfiledPidControllerValues {
  p: number;
  i: number;
  d: number;
  goal: number;
}

export interface ProfiledPidControllerProps extends StyleProps {
  /** Proportional gain. */
  p?: number;
  /** Integral gain. */
  i?: number;
  /** Derivative gain. */
  d?: number;
  /** The goal. */
  goal?: number;
  /** Called with all four values when one is edited. */
  onChange?: (values: ProfiledPidControllerValues) => void;
}

/** Inputs for a WPILib ProfiledPIDController's gains and goal. */
export function ProfiledPidController({ p = 0, i = 0, d = 0, goal = 0, onChange, className, style }: ProfiledPidControllerProps) {
  useStyles('pid', css);
  const { row } = useGainRows<ProfiledPidControllerValues>({ p, i, d, goal }, onChange);
  return (
    <div className={cx('fwc-pid', className)} style={style}>
      {row('p', 'P')}
      {row('i', 'I')}
      {row('d', 'D')}
      {row('goal', 'Goal')}
    </div>
  );
}

export interface PidCommandValues {
  p: number;
  i: number;
  d: number;
  setpoint: number;
  running: boolean;
}

export interface PidCommandProps extends StyleProps {
  /** Proportional gain. */
  p?: number;
  /** Integral gain. */
  i?: number;
  /** Derivative gain. */
  d?: number;
  /** The target. */
  setpoint?: number;
  /** Whether the command is running. */
  running?: boolean;
  /** Called with all the values when one is edited or the command is started or stopped. */
  onChange?: (values: PidCommandValues) => void;
}

/** Inputs for a WPILib PIDCommand: its gains, its setpoint, and a box to run it. */
export function PidCommand({ p = 0, i = 0, d = 0, setpoint = 0, running = false, onChange, className, style }: PidCommandProps) {
  useStyles('pid', css);
  const id = useId();
  const [isRunning, setRunning] = useSyncedState(running);
  const { current, row } = useGainRows({ p, i, d, setpoint }, (values) => onChange?.({ ...values, running: isRunning }));

  return (
    <div className={cx('fwc-pid', className)} style={style}>
      <input
        type="checkbox"
        id={id}
        checked={isRunning}
        onChange={() => {
          setRunning(!isRunning);
          onChange?.({ ...current, running: !isRunning });
        }}
      />
      <label htmlFor={id} className="fwc-pid-running">
        Running
      </label>
      {row('p', 'P')}
      {row('i', 'I')}
      {row('d', 'D')}
      {row('setpoint', 'Setpoint')}
    </div>
  );
}
