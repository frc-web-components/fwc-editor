import { useCallback, useEffect, useRef, useState } from 'react';
import { useNt4Store } from '@frc-web-components/react';

// A pretend flywheel shooter: one motor spinning a heavy wheel. It's controlled the way
// a real one usually is, with WPILib's SimpleMotorFeedforward and PIDController:
//
//   voltage = kS + kV * target speed      the feedforward: the voltage that should hold the target speed
//           + kP * (target speed - speed)  the feedback: more voltage the further off it is
//
// What it does goes to NetworkTables as mock data, in the topics YourRobot.tsx lists, so the
// charts read it the way they read a real robot's, and it shows up in the Sources tab.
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

/** The table it publishes to. */
export const PRACTICE_TABLE = '/Telemetry/Shooter';

export function usePracticeFlywheel() {
  const [target, setTarget] = useState(0);
  const [gains, setGains] = useState<Gains>({ kS: 0, kV: 0.0015, kP: 0.0002 });

  // The wheel itself. It changes 50 times a second, so it's kept in a ref, not state, and
  // nothing re-renders each time it changes.
  const wheel = useRef({ speed: 0, battery: BATTERY_VOLTS });

  // The newest target and gains, for the loop below.
  const control = useRef({ target, gains });
  control.current = { target, gains };

  useEffect(() => {
    const robot = useNt4Store.mock();
    const timer = setInterval(() => {
      const w = wheel.current;
      const { target, gains } = control.current;

      // What the robot code does every loop: read the encoder (it's a little noisy) and
      // work out the voltage to send to the motor.
      const measuredSpeed = w.speed + (Math.random() - 0.5) * 20;
      let voltage = gains.kS * Math.sign(target) + gains.kV * target + gains.kP * (target - measuredSpeed);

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

      const current = (voltage - backEmf) / MOTOR_RESISTANCE;
      w.battery = BATTERY_VOLTS - BATTERY_RESISTANCE * Math.abs(current);

      // What the robot code would publish with Telemetry.log.
      robot.set({
        [`${PRACTICE_TABLE}/Target`]: target,
        [`${PRACTICE_TABLE}/Speed`]: measuredSpeed,
        [`${PRACTICE_TABLE}/Voltage`]: voltage,
        [`${PRACTICE_TABLE}/Current`]: current,
        [`${PRACTICE_TABLE}/Battery`]: w.battery,
      });
    }, LOOP_SECONDS * 1000);
    return () => {
      clearInterval(timer);
      robot.stop();
    };
  }, []);

  // A game piece going through the shooter takes some of the wheel's speed with it.
  const shoot = useCallback(() => {
    wheel.current.speed *= 0.75;
  }, []);

  return { target, setTarget, gains, setGains, shoot };
}
