import { LineChart } from '@mui/x-charts/LineChart';
import type { FlywheelHistory } from '../FlywheelCharts';

// The target speed, the measured speed and the motor's voltage over the last few seconds.
// Speeds and voltages are very different sizes, so each gets its own y axis: speed on
// the left and voltage on the right. Each line picks its axis with yAxisId.
export function ResponseChart({ history, seconds }: { history: FlywheelHistory; seconds: number }) {
  const { time, values, now } = history;

  return (
    <LineChart
      height={320}
      // New samples come 60 times a second; animating each one would only make it lag.
      skipAnimation
      // The x axis is "seconds ago": 0 is now, and older samples slide off to the left.
      xAxis={[
        {
          data: time.map((t) => t - now),
          min: -seconds,
          max: 0,
          label: 'Seconds ago',
          valueFormatter: (t: number) => (-t).toFixed(1),
        },
      ]}
      yAxis={[
        { id: 'rpm', label: 'rpm', min: 0 },
        { id: 'volts', label: 'volts', position: 'right', min: -12, max: 12 },
      ]}
      series={[
        // stepAfter draws the target as jumps, which is what it does.
        { data: values.target ?? [], label: 'Target', yAxisId: 'rpm', curve: 'stepAfter', showMark: false },
        { data: values.speed ?? [], label: 'Speed', yAxisId: 'rpm', curve: 'linear', showMark: false },
        { data: values.voltage ?? [], label: 'Voltage', yAxisId: 'volts', curve: 'linear', showMark: false },
      ]}
    />
  );
}
