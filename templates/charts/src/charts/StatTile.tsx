import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';

// A value right now, in big numbers, with a sparkline under it: a small line chart with
// no axes that shows at a glance whether the value is climbing, falling or steady.
export function StatTile({ label, unit, data = [], digits = 1 }: { label: string; unit: string; data?: (number | null)[]; digits?: number }) {
  // A sparkline needs numbers, so leave out the samples with no value.
  const numbers = data.filter((value) => value !== null);
  const latest = numbers.at(-1);

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h4">
        {latest === undefined ? '–' : latest.toFixed(digits)} <Typography component="span">{unit}</Typography>
      </Typography>
      {/* New samples come 60 times a second; animating each one would only make it lag. */}
      <SparkLineChart data={numbers} height={50} area skipAnimation />
    </Paper>
  );
}
