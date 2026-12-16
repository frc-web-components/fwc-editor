import { useEffect, useRef } from 'react';
import { useNt4Store } from '@frc-web-components/react';

// A pretend swerve drive, driven by the keyboard. It works out the same numbers a real
// robot's swerve code does, and fills NetworkTables with them as mock data, in the topics
// YAGSL 2027 and YAMS publish (YourRobot.tsx lists them). So useSwerveDrive reads them like
// a real robot's, and they show up in the Sources tab. They're WPILib structs, such as
// SwerveModuleVelocity and Rotation2d.
//
// Angles are in radians, counterclockwise. Speeds are in meters per second. Like in
// WPILib, x is forward and y is to the left.

/** The fastest a module can drive, in meters per second. */
const MAX_SPEED = 4.5;
/** The fastest the robot turns, in radians per second: one turn a second. */
const MAX_TURN_SPEED = 2 * Math.PI;
/** How fast a module can turn to a new angle, in radians per second. */
const MODULE_TURN_SPEED = 3 * Math.PI;
/** How fast a module can speed up or slow down, in meters per second, per second. */
const ACCELERATION = 8;
/** The table it publishes to. */
export const PRACTICE_TABLE = '/Mechanisms/swerve';
/** Where each module is from the center of the robot, in meters: front left, front right, back left, back right. */
export const MODULES = [
  { x: 0.3, y: 0.3 },
  { x: 0.3, y: -0.3 },
  { x: -0.3, y: 0.3 },
  { x: -0.3, y: -0.3 },
];

interface ModuleState {
  angle: number;
  speed: number;
}

/** An angle moved into -π to π, so we always turn the short way around. */
function wrap(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Moves value toward target by at most step. */
function approach(value: number, target: number, step: number) {
  return value + Math.max(-step, Math.min(step, target - value));
}

/** Which way the keys say to drive, each from -1 to 1. */
function readKeys(keys: Set<string>) {
  const pressed = (...names: string[]) => (names.some((name) => keys.has(name)) ? 1 : 0);
  return {
    forward: pressed('w', 'ArrowUp') - pressed('s', 'ArrowDown'),
    left: pressed('a', 'ArrowLeft') - pressed('d', 'ArrowRight'),
    turnLeft: pressed('q') - pressed('e'),
  };
}

/**
 * The practice robot. With fieldOriented on, W drives up the screen whichever way the
 * robot faces, the way most teams drive. Off, W drives the way the robot faces.
 */
export function usePracticeSwerve(fieldOriented: boolean) {
  // The newest setting, for the loop below.
  const isFieldOriented = useRef(fieldOriented);
  isFieldOriented.current = fieldOriented;

  // The keys held down right now.
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Typing in a box shouldn't drive the robot.
      if (e.target instanceof HTMLInputElement) return;
      keys.current.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (e.key.startsWith('Arrow')) e.preventDefault(); // Don't scroll the page.
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const letGo = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', letGo);
    };
  }, []);

  useEffect(() => {
    const robot = useNt4Store.mock({ [`${PRACTICE_TABLE}/.type`]: 'SwerveDrive' });

    // What the robot is doing. These change every frame, so they're kept here rather
    // than in React state.
    let heading = 0;
    let measured: ModuleState[] = MODULES.map(() => ({ angle: 0, speed: 0 }));
    let desired: ModuleState[] = MODULES.map(() => ({ angle: 0, speed: 0 }));

    let lastTime = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const dt = Math.min(0.1, (time - lastTime) / 1000); // Seconds since the last frame.
      lastTime = time;

      // 1. What the driver wants: speeds across the field, and a turn speed.
      const input = readKeys(keys.current);
      const length = Math.hypot(input.forward, input.left) || 1; // So diagonals aren't faster.
      const fieldX = (input.forward / length) * MAX_SPEED;
      const fieldY = (input.left / length) * MAX_SPEED;
      const turn = input.turnLeft * MAX_TURN_SPEED;

      // 2. The same speeds relative to the robot, turning them by the robot's heading.
      const angle = isFieldOriented.current ? heading : 0;
      const vx = Math.cos(angle) * fieldX + Math.sin(angle) * fieldY;
      const vy = -Math.sin(angle) * fieldX + Math.cos(angle) * fieldY;

      // 3. Each module's desired state (inverse kinematics). A module's velocity is the
      //    robot's, plus how fast the turn moves the module around the center.
      desired = MODULES.map((module, i) => {
        const moduleX = vx - turn * module.y;
        const moduleY = vy + turn * module.x;
        const speed = Math.hypot(moduleX, moduleY);
        // Standing still, keep pointing the same way rather than snapping to the front.
        return { angle: speed > 0.001 ? Math.atan2(moduleY, moduleX) : desired[i].angle, speed };
      });

      // 4. If any module would have to go faster than it can, slow them all down together.
      const fastest = Math.max(...desired.map((state) => state.speed));
      if (fastest > MAX_SPEED) {
        desired = desired.map((state) => ({ ...state, speed: (state.speed * MAX_SPEED) / fastest }));
      }

      // 5. Never turn a module more than a quarter turn: point it the opposite way and
      //    drive it backward instead. WPILib calls this optimizing.
      desired = desired.map((state, i) =>
        Math.abs(wrap(state.angle - measured[i].angle)) > Math.PI / 2
          ? { angle: wrap(state.angle + Math.PI), speed: -state.speed }
          : state,
      );

      // 6. The modules can't change at once: they turn and speed up a bit each frame.
      //    That's why the blue (measured) lags behind the red (desired).
      measured = measured.map((state, i) => {
        const error = wrap(desired[i].angle - state.angle);
        const newAngle = wrap(state.angle + approach(0, error, MODULE_TURN_SPEED * dt));
        // A module pointing the wrong way shouldn't drive full speed yet.
        const target = desired[i].speed * Math.cos(error);
        return { angle: newAngle, speed: approach(state.speed, target, ACCELERATION * dt) };
      });

      // 7. How the robot actually moves, from the measured states (forward kinematics),
      //    and its new heading.
      let robotX = 0;
      let robotY = 0;
      let robotTurn = 0;
      measured.forEach((state, i) => {
        const moduleX = Math.cos(state.angle) * state.speed;
        const moduleY = Math.sin(state.angle) * state.speed;
        const { x, y } = MODULES[i];
        robotX += moduleX / MODULES.length;
        robotY += moduleY / MODULES.length;
        robotTurn += (x * moduleY - y * moduleX) / (x * x + y * y) / MODULES.length;
      });
      heading = wrap(heading + robotTurn * dt);

      // 8. Publish it all, as the structs a robot would.
      const toStructs = (states: ModuleState[]) => ({
        type: 'struct:SwerveModuleVelocity[]',
        value: states.map((state) => ({ angle: { value: state.angle }, velocity: state.speed })),
      });
      robot.set({
        [`${PRACTICE_TABLE}/states/current`]: toStructs(measured),
        [`${PRACTICE_TABLE}/states/desired`]: toStructs(desired),
        [`${PRACTICE_TABLE}/rotation`]: { type: 'struct:Rotation2d', value: { value: heading } },
        [`${PRACTICE_TABLE}/maxModuleVelocity`]: MAX_SPEED,
        [`${PRACTICE_TABLE}/chassis/current`]: {
          type: 'struct:ChassisVelocities',
          value: { vx: robotX, vy: robotY, omega: robotTurn },
        },
      });

      frame = requestAnimationFrame(step);
    });

    return () => {
      cancelAnimationFrame(frame);
      robot.stop();
    };
  }, []);
}
