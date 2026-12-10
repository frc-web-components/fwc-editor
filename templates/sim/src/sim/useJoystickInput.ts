import { useEffect, useRef, useState } from 'react';
import { useWpilibWsConnection, useWpilibWsStore } from '@frc-web-components/react';

/** Where joystick 0's values come from. */
export type JoystickSource = 'off' | 'keyboard' | 'gamepad';

export interface JoystickState {
  /** -1 to 1. Up on a stick is negative, as on a real one. */
  axes: number[];
  /** buttons[0] is button 1. */
  buttons: boolean[];
  /** Degrees clockwise from up, or -1 when not pressed. */
  povs: number[];
}

/** Six axes, ten buttons and a POV, laid out as the FRC Driver Station lays out an Xbox controller. */
const AXIS_COUNT = 6;
const BUTTON_COUNT = 10;

const NEUTRAL: JoystickState = {
  axes: Array(AXIS_COUNT).fill(0),
  buttons: Array(BUTTON_COUNT).fill(false),
  povs: [-1],
};

/** How often the input is read, in milliseconds. The robot program runs every 20 ms. */
const POLL_MS = 20;

// ---- Keyboard ---------------------------------------------------------------------

/**
 * The keyboard as a gamepad:
 *   W A S D   left stick (axes 1 and 0)
 *   I J K L   right stick (axes 5 and 4)
 *   Q, E      left and right triggers (axes 2 and 3)
 *   1 ... 0   buttons 1 to 10
 *   arrows    the POV
 */
export const KEYBOARD_HELP = [
  ['W A S D', 'Left stick (axes 0, 1)'],
  ['I J K L', 'Right stick (axes 4, 5)'],
  ['Q, E', 'Triggers (axes 2, 3)'],
  ['1 … 0', 'Buttons 1 to 10'],
  ['Arrow keys', 'POV'],
] as const;

const axis = (keys: Set<string>, minus: string, plus: string) => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);

function fromKeyboard(keys: Set<string>): JoystickState {
  const x = axis(keys, 'ArrowLeft', 'ArrowRight');
  const y = axis(keys, 'ArrowUp', 'ArrowDown');
  // atan2 of (x, -y) is the angle clockwise from up.
  const pov = x === 0 && y === 0 ? -1 : (Math.round((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360;
  return {
    axes: [
      axis(keys, 'KeyA', 'KeyD'),
      axis(keys, 'KeyW', 'KeyS'),
      keys.has('KeyQ') ? 1 : 0,
      keys.has('KeyE') ? 1 : 0,
      axis(keys, 'KeyJ', 'KeyL'),
      axis(keys, 'KeyI', 'KeyK'),
    ],
    buttons: Array.from({ length: BUTTON_COUNT }, (_, i) => keys.has(`Digit${(i + 1) % 10}`)),
    povs: [pov],
  };
}

/** Typing in a text box shouldn't drive the robot. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

// ---- Gamepad ----------------------------------------------------------------------

/**
 * Whether this browser lets the page read gamepads. Browsers only allow it on
 * pages served over https or from localhost.
 */
export const gamepadsSupported = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';

function firstGamepad(): Gamepad | null {
  if (!gamepadsSupported) return null;
  try {
    return navigator.getGamepads().find((g): g is Gamepad => g !== null && g.connected) ?? null;
  } catch {
    // Some browsers throw instead of leaving getGamepads out.
    return null;
  }
}

function fromGamepad(pad: Gamepad): JoystickState {
  // Browsers lay out most gamepads the same way, the "standard" mapping. Reorder
  // it to the Driver Station's. Anything else is passed through as it comes.
  if (pad.mapping !== 'standard') {
    return {
      axes: pad.axes.slice(0, 12),
      buttons: pad.buttons.slice(0, 64).map((b) => b.pressed),
      povs: [-1],
    };
  }
  const b = (i: number) => pad.buttons[i]?.pressed ?? false;
  const x = (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
  const y = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
  return {
    axes: [pad.axes[0] ?? 0, pad.axes[1] ?? 0, pad.buttons[6]?.value ?? 0, pad.buttons[7]?.value ?? 0, pad.axes[2] ?? 0, pad.axes[3] ?? 0],
    // A, B, X, Y, left bumper, right bumper, back, start, left stick, right stick
    buttons: [0, 1, 2, 3, 4, 5, 8, 9, 10, 11].map(b),
    povs: [x === 0 && y === 0 ? -1 : (Math.round((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360],
  };
}

// ---- The hook ---------------------------------------------------------------------

const same = (a: JoystickState, b: JoystickState) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Reads the keyboard or a gamepad and sends it to the simulator as joystick
 * `port`, whenever it changes. Returns what it last sent, and the gamepad's name
 * when one is in use.
 */
export function useJoystickInput(source: JoystickSource, port = 0): { state: JoystickState; gamepadName: string | null } {
  const update = useWpilibWsStore((s) => s.update);
  const { isConnected } = useWpilibWsConnection();
  const [state, setState] = useState<JoystickState>(NEUTRAL);
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const keys = useRef(new Set<string>());

  // Keys held down, while the keyboard is the source.
  useEffect(() => {
    if (source !== 'keyboard') return;
    const held = keys.current;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      held.add(e.code);
      // Arrow keys would scroll the page.
      if (e.code.startsWith('Arrow')) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => held.delete(e.code);
    // Keys released while the page doesn't have focus never send keyup.
    const blur = () => held.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      held.clear();
    };
  }, [source]);

  // Reads the source and sends it when it changes. A new connection gets it again.
  useEffect(() => {
    if (!isConnected) return;
    let last: JoystickState | null = null;

    const poll = () => {
      let next = NEUTRAL;
      if (source === 'keyboard') {
        next = fromKeyboard(keys.current);
      } else if (source === 'gamepad') {
        const pad = firstGamepad();
        setGamepadName(pad?.id ?? null);
        if (pad) next = fromGamepad(pad);
      }
      if (last && same(last, next)) return;
      last = next;
      setState(next);
      update('Joystick', port, { '>axes': next.axes, '>buttons': next.buttons, '>povs': next.povs });
      // Joystick values reach the robot program with the driver station's next update.
      update('DriverStation', '', { '>new_data': true });
    };

    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [source, port, isConnected, update]);

  return { state, gamepadName: source === 'gamepad' ? gamepadName : null };
}
