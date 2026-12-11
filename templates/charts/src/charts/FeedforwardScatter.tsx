import Typography from '@mui/material/Typography';
import { ScatterChart } from '@mui/x-charts/ScatterChart';
import type { FlywheelHistory } from '../FlywheelCharts';

// Each sample as a dot: how fast the wheel was going (x) and the voltage it took (y).
//
// While the wheel holds a speed, the voltage it takes is kS + kV * speed: a straight line.
// So the dots from times it held a speed line up, and fitting a line through them gives
// kS (where it meets the y axis) and kV (how steeply it climbs). The dots from times it
// was speeding up or slowing down are off the line, so they're drawn in another color and
// left out of the fit.
export function FeedforwardScatter({ history }: { history: FlywheelHistory }) {
  const { time } = history;
  const { speed = [], voltage = [] } = history.values;

  const holding: Point[] = [];
  const changing: Point[] = [];
  let earlier = 0; // The sample from a quarter second before sample i.
  speed.forEach((x, i) => {
    while (time[earlier + 1] <= time[i] - 0.25) earlier++;
    const y = voltage[i];
    if (x === null || y === null) return;
    // Holding a speed: within 40 rpm of where it was a quarter second ago.
    const before = speed[earlier];
    const steady = time[i] - time[earlier] >= 0.25 && before !== null && Math.abs(x - before) < 40;
    (steady && x > 100 ? holding : changing).push({ x, y, id: i });
  });
  const fit = fitLine(holding);

  return (
    <>
      <ScatterChart
        height={300}
        skipAnimation
        xAxis={[{ label: 'Speed (rpm)', min: 0 }]}
        yAxis={[{ label: 'Voltage (V)' }]}
        series={[
          { data: holding, label: 'Holding a speed', markerSize: 3 },
          { data: changing, label: 'Speeding up or slowing down', markerSize: 2, color: '#bdbdbd' },
        ]}
      />
      <Typography>
        {fit
          ? `The line: kS ≈ ${fit.intercept.toFixed(2)} V, kV ≈ ${fit.slope.toFixed(5)} V per rpm. Try them in the practice robot's gains.`
          : 'Hold the flywheel at two or more different speeds for a few seconds each to find kS and kV.'}
      </Typography>
    </>
  );
}

type Point = { x: number; y: number; id: number };

// The straight line closest to the points (least squares), or undefined if the points
// are all at about the same speed, which isn't enough to tell how steep the line is.
function fitLine(points: Point[]) {
  if (points.length < 2) return undefined;
  const xs = points.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < 500) return undefined;

  const meanX = xs.reduce((sum, x) => sum + x, 0) / points.length;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  let covariance = 0;
  let variance = 0;
  for (const { x, y } of points) {
    covariance += (x - meanX) * (y - meanY);
    variance += (x - meanX) ** 2;
  }
  const slope = covariance / variance;
  return { slope, intercept: meanY - slope * meanX };
}
