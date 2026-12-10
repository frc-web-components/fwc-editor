import { useCallback, useEffect, useRef, useState } from 'react';
import { useWpilibWsConnection, useWpilibWsStore, type DriverStationPayload } from '@frc-web-components/react';

/** How long each period of a practice match is, in seconds. Change them to match this season's game. */
export const AUTO_SECONDS = 15;
export const TELEOP_SECONDS = 135;

/** How often the match time is sent to the robot program, in milliseconds. */
const TICK_MS = 100;

export type MatchPeriod = 'autonomous' | 'teleoperated';

export interface PracticeMatch {
  /** The period being played, or null when no match is running. */
  period: MatchPeriod | null;
  /** Seconds left in the period. */
  timeLeft: number;
  start: () => void;
  /** Ends the match early and disables the robot. */
  stop: () => void;
}

/**
 * Plays a match the way the field does: autonomous, then teleoperated, enabled and
 * with the FMS attached, counting the match time down. The robot program sees
 * DriverStation.isFMSAttached() and the match time, as on a real field.
 */
export function usePracticeMatch(): PracticeMatch {
  const update = useWpilibWsStore((s) => s.update);
  const { isConnected } = useWpilibWsConnection();
  const [period, setPeriod] = useState<MatchPeriod | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const sendDriverStation = useCallback(
    (data: DriverStationPayload) => update('DriverStation', '', { ...data, '>new_data': true }),
    [update],
  );

  const stop = useCallback(() => {
    if (timer.current === null) return;
    clearInterval(timer.current);
    timer.current = null;
    setPeriod(null);
    sendDriverStation({ '>enabled': false, '>fms': false, '>match_time': -1 });
  }, [sendDriverStation]);

  const start = useCallback(() => {
    if (timer.current !== null) return;
    const startedAt = performance.now();
    let current: MatchPeriod | null = null;

    const tick = () => {
      const elapsed = (performance.now() - startedAt) / 1000;
      if (elapsed >= AUTO_SECONDS + TELEOP_SECONDS) {
        stop();
        return;
      }
      const next: MatchPeriod = elapsed < AUTO_SECONDS ? 'autonomous' : 'teleoperated';
      const left = (next === 'autonomous' ? AUTO_SECONDS : AUTO_SECONDS + TELEOP_SECONDS) - elapsed;
      if (next !== current) {
        current = next;
        setPeriod(next);
        sendDriverStation({
          '>fms': true,
          '>robotMode': next === 'autonomous' ? 1 : 2,
          '>enabled': true,
          '>match_time': left,
        });
      } else {
        sendDriverStation({ '>match_time': left });
      }
      setTimeLeft(left);
    };

    timer.current = setInterval(tick, TICK_MS);
    tick();
  }, [sendDriverStation, stop]);

  // A match can't go on without the simulator, or once the page is closed.
  useEffect(() => {
    if (!isConnected) stop();
  }, [isConnected, stop]);
  useEffect(
    () => () => {
      if (timer.current !== null) clearInterval(timer.current);
    },
    [],
  );

  return { period, timeLeft, start, stop };
}
