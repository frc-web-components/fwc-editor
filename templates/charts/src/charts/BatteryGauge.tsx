import { Gauge, gaugeClasses } from '@mui/x-charts/Gauge';

// The battery's voltage on a gauge. The arc's color says whether to worry: a robot
// browns out (cuts power to its motors) when the battery drops below about 6.8 V.
export function BatteryGauge({ volts }: { volts?: number }) {
  let color = '#2e7d32'; // green: fine
  if (volts === undefined) color = '#9e9e9e';
  else if (volts < 9) color = '#d32f2f'; // red: close to browning out
  else if (volts < 11) color = '#ed6c02'; // orange: sagging

  return (
    <Gauge
      height={180}
      value={volts ?? null}
      valueMin={6}
      valueMax={13}
      startAngle={-110}
      endAngle={110}
      innerRadius="75%"
      text={({ value }) => (value === null ? '–' : `${value.toFixed(1)} V`)}
      sx={{
        [`& .${gaugeClasses.valueArc}`]: { fill: color },
        [`& .${gaugeClasses.valueText}`]: { fontSize: 24 },
      }}
    />
  );
}
