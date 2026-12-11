import { useState } from 'react';
import Box from '@mui/material/Box';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { PracticeRobot } from './PracticeRobot';
import { YourRobot } from './YourRobot';

// Charts of live robot data, drawn with MUI X Charts (https://mui.com/x/react-charts/).
// Each shows a flywheel shooter a different way:
//
//   StatTile            a number and a sparkline         charts/StatTile.tsx
//   BatteryGauge        a gauge                          charts/BatteryGauge.tsx
//   ResponseChart       a line chart over time           charts/ResponseChart.tsx
//   FeedforwardScatter  a scatter plot of two values     charts/FeedforwardScatter.tsx
//   RecoveryBars        a bar chart of events            charts/RecoveryBars.tsx
//
// Charts draw lists of values, and robot data comes one value at a time, so
// useHistory.ts keeps a list of the last few seconds of samples for them to draw.
//
// Try it:
//   - Tune the practice flywheel (open PracticeRobot.tsx for what to try).
//   - Then switch to "Your robot" to chart your own robot's flywheel
//     (open YourRobot.tsx to see what your robot code needs to publish).

export default function App() {
  const [robot, setRobot] = useState<'practice' | 'yours'>('practice');

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h4" gutterBottom>
        Charts
      </Typography>

      <ToggleButtonGroup exclusive size="small" value={robot} onChange={(_, value) => value && setRobot(value)} sx={{ mb: 2 }}>
        <ToggleButton value="practice">Practice robot</ToggleButton>
        <ToggleButton value="yours">Your robot</ToggleButton>
      </ToggleButtonGroup>

      {robot === 'practice' ? <PracticeRobot /> : <YourRobot />}
    </Box>
  );
}
