import { useCallback, useEffect, useRef, useState } from 'react';
import type { FlywheelSample } from '../FlywheelCharts';

// A pretend flywheel shooter: one motor spinning a heavy wheel. It's controlled the way
// a real one usually is, with WPILib's SimpleMotorFeedforward and PIDController:
//
//   voltage = kS + kV * target speed      the feedforward: the voltage that should hold the target speed
//           + kP * (target speed - speed)  the feedback: more voltage the further off it is
//
// Speeds are in rpm, so kV is in volts per rpm and kP in volts per rpm of error.

export interface Gains {
  kS: number;
  kV: number;
  kP: number;
}

// How the real motor and wheel behave. The robot code doesn't get to know these: working
// out kS and kV from what the wheel does is part of tuning it (the scatter plot helps).
const FRICTION_VOLTS = 0.25; // The voltage it takes just to get the wheel turning.
const VOLTS_PER_RPM = 0.002; // The voltage it takes to hold each rpm. 12 V spins it to about 6000 rpm.
const VOLTS_PER_RPM_PER_SECOND = 0.0006; // The voltage it takes to speed up. Heavier wheels need more.
const MOTOR_RESISTANCE = 0.05; // Ohms. Sets how much current the motor draws.
const CURRENT_LIMIT = 60; // Amps. The motor controller keeps the current below this.
const BATTERY_VOLTS = 12.6; // A charged battery, with nothing running.
const BATTERY_RESISTANCE = 0.02; // Ohms. Why the battery's voltage drops while the motor draws current.

const LOOP_SECONDS = 0.02; // The robot code runs 50 times a second.

export function usePracticeFlywheel() {
  const [target, setTarget] = useState(0);
  const [gains, setGains] = useState<Gains>({ kS: 0, kV: 0.0015, kP: 0.0002 });

  // The wheel itself. It changes 50 times a second, so it's kept in a ref, not state:
  // the charts read it when they want it, and nothing re-renders each time it changes.
  const wheel = useRef({ speed: 0, measuredSpeed: 0, voltage: 0, current: 0, battery: BATTERY_VOLTS });

  // The newest target and gains, for the loop below.
  const control = useRef({ target, gains });
  control.current = { target, gains };

  useEffect(() => {
    const timer = setInterval(() => {
      const w = wheel.current;
      const { target, gains } = control.current;

      // What the robot code does every loop: read the encoder (it's a little noisy) and
      // work out the voltage to send to the motor.
      w.measuredSpeed = w.speed + (Math.random() - 0.5) * 20;
      let voltage = gains.kS * Math.sign(target) + gains.kV * target + gains.kP * (target - w.measuredSpeed);

      // The motor controller can't send more than the battery has, and keeps the current
      // below its limit.
      voltage = Math.max(-w.battery, Math.min(w.battery, voltage));
      const backEmf = VOLTS_PER_RPM * w.speed;
      const maxDifference = CURRENT_LIMIT * MOTOR_RESISTANCE;
      voltage = Math.max(backEmf - maxDifference, Math.min(backEmf + maxDifference, voltage));

      // What the wheel does with that voltage. Friction works against the way it turns,
      // and a wheel standing still doesn't move until the voltage beats friction.
      let friction = FRICTION_VOLTS * Math.sign(w.speed);
      if (w.speed === 0) friction = Math.max(-FRICTION_VOLTS, Math.min(FRICTION_VOLTS, voltage));
      const acceleration = (voltage - friction - backEmf) / VOLTS_PER_RPM_PER_SECOND;
      const speed = w.speed + acceleration * LOOP_SECONDS;
      // Friction slows the wheel to a stop, never past it.
      w.speed = w.speed !== 0 && Math.sign(speed) !== Math.sign(w.speed) ? 0 : speed;

      w.voltage = voltage;
      w.current = (voltage - backEmf) / MOTOR_RESISTANCE;
      w.battery = BATTERY_VOLTS - BATTERY_RESISTANCE * Math.abs(w.current);
    }, LOOP_SECONDS * 1000);
    return () => clearInterval(timer);
  }, []);

  // A game piece going through the shooter takes some of the wheel's speed with it.
  const shoot = useCallback(() => {
    wheel.current.speed *= 0.75;
  }, []);

  // What the robot code would publish to NetworkTables, read by the charts.
  const read = useCallback(
    (): FlywheelSample => ({
      target: control.current.target,
      speed: wheel.current.measuredSpeed,
      voltage: wheel.current.voltage,
      current: wheel.current.current,
      battery: wheel.current.battery,
    }),
    [],
  );

  return { target, setTarget, gains, setGains, shoot, read };
}
