import { useEffect, useRef, useState } from 'react';
import Typography from '@mui/material/Typography';
import { BarChart } from '@mui/x-charts/BarChart';
import type { FlywheelHistory } from '../FlywheelCharts';

// A bar for each shot: how long the flywheel took to get back to its target speed.
//
// The samples don't say when a shot happened, so this works it out from them: the speed
// was holding at the target, then dropped well below it (a shot), then came back. Charts
// of things worked out like this, rather than of the raw values, are often the ones that
// answer the question you have, here "how quickly can we shoot again?".
export function RecoveryBars({ history }: { history: FlywheelHistory }) {
  const shots = useRecoveryTimes(history);

  if (shots.length === 0) {
    return <Typography sx={{ mt: 2 }}>No shots yet. Bars appear once the flywheel holds its target and you shoot.</Typography>;
  }
  return (
    <BarChart
      height={300}
      xAxis={[{ scaleType: 'band', data: shots.map((shot) => `Shot ${shot.number}`) }]}
      yAxis={[{ label: 'Seconds', min: 0 }]}
      series={[
        {
          data: shots.map((shot) => shot.seconds),
          label: 'Time to recover',
          valueFormatter: (seconds) => `${seconds?.toFixed(2)} s`,
          // Writes each bar's value on it.
          barLabel: (item) => item.value?.toFixed(2),
        },
      ]}
    />
  );
}

const CLOSE = 0.03; // Within 3% of the target counts as at the target.
const DROPPED = 0.1; // More than 10% below it counts as a shot.

/** The last 10 shots: how many seconds each took to get back within 3% of the target. */
function useRecoveryTimes({ latest, now }: FlywheelHistory) {
  const [shots, setShots] = useState<{ number: number; seconds: number }[]>([]);
  // What we've seen so far, kept between samples.
  const seen = useRef<{ target?: number; atTarget?: boolean; leftAt?: number; shot?: boolean; count: number }>({ count: 0 });

  // Runs once for each new sample.
  useEffect(() => {
    const s = seen.current;
    const { target, speed } = latest;
    if (target === undefined || speed === undefined || target <= 0 || target !== s.target) {
      // A new target: the speed changing now is the wheel getting there, not a shot.
      seen.current = { target, count: s.count };
      return;
    }
    const below = (target - speed) / target;
    if (!s.atTarget) {
      s.atTarget = below < CLOSE;
    } else if (s.leftAt === undefined) {
      if (below >= CLOSE) s.leftAt = now; // It left the target: maybe a shot.
    } else if (below >= DROPPED) {
      s.shot = true; // It dropped too far to be noise.
    } else if (below < CLOSE) {
      // Back at the target.
      if (s.shot) {
        s.count++;
        const shot = { number: s.count, seconds: now - s.leftAt };
        setShots((old) => [...old, shot].slice(-10));
      }
      s.leftAt = undefined;
      s.shot = false;
    }
  }, [latest, now]);

  return shots;
}
