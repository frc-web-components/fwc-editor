import { useState } from 'react';
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { useNt4Store } from '@frc-web-components/react';
import { useHistory } from './useHistory';
import type { History } from './useHistory';
import { BatteryGauge } from './charts/BatteryGauge';
import { FeedforwardScatter } from './charts/FeedforwardScatter';
import { RecoveryBars } from './charts/RecoveryBars';
import { ResponseChart } from './charts/ResponseChart';
import { StatTile } from './charts/StatTile';

/** What the charts show about a flywheel. */
export type FlywheelSample = {
  /** The speed the code is asking for, in rpm. */
  target?: number;
  /** The speed the encoder measures, in rpm. */
  speed?: number;
  /** The voltage sent to the motor. */
  voltage?: number;
  /** The current the motor draws, in amps. */
  current?: number;
  /** The battery's voltage. */
  battery?: number;
};

export type FlywheelHistory = History<FlywheelSample>;

// This is the part to copy for charts of your own: it looks up each topic's newest value in
// the flywheel's table, which the practice robot and yours both publish to.
function readFlywheel(table: string): FlywheelSample {
  // getState() reads the store without re-rendering the component when it changes.
  const topics = useNt4Store.getState().topics;
  const number = (name: string) => {
    const value = topics[`${table}/${name}`]?.value;
    return typeof value === 'number' ? value : undefined;
  };
  return {
    target: number('Target'),
    speed: number('Speed'),
    voltage: number('Voltage'),
    current: number('Current'),
    battery: number('Battery'),
  };
}

// All the charts, drawn from one history of samples. useHistory calls readFlywheel 60
// times a second and keeps the list of samples the charts draw.
export function FlywheelCharts({ table }: { table: string }) {
  const [paused, setPaused] = useState(false);

  // The last 30 seconds. The line chart shows the newest 10 of them; the scatter plot
  // uses all 30, so it has the speeds you held a little while ago too.
  const history = useHistory(() => readFlywheel(table), { seconds: 30, rate: 60, paused });
  const { values } = history;

  return (
    // Four columns on a wide screen, one on a narrow one.
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr)' } }}>
      <Box sx={{ gridColumn: '1 / -1' }}>
        {/* Pause to hover over the charts and read exact values while they hold still. */}
        <Button variant="outlined" onClick={() => setPaused(!paused)}>
          {paused ? 'Resume charts' : 'Pause charts'}
        </Button>
      </Box>

      {/* A number for each value right now, with a small line of where it's been. */}
      <StatTile label="Speed" unit="rpm" digits={0} data={values.speed} />
      <StatTile label="Motor voltage" unit="V" data={values.voltage} />
      <StatTile label="Motor current" unit="A" data={values.current} />

      <Panel columns={1} title="Battery" about="A gauge: one value, against the range it should be in.">
        <BatteryGauge volts={history.latest.battery} />
      </Panel>

      <Panel
        columns={4}
        title="Speed over time"
        about="A line chart: how values change over time. Watch the speed chase the target, and the voltage that pushes it there."
      >
        <ResponseChart history={history} seconds={10} />
      </Panel>

      <Panel
        columns={2}
        title="Voltage against speed"
        about="A scatter plot: how one value depends on another. Hold the flywheel at a few speeds and the points line up; the line gives you kS and kV."
      >
        <FeedforwardScatter history={history} />
      </Panel>

      <Panel
        columns={2}
        title="Time to recover after each shot"
        about="A bar chart: one bar for each event, worked out from the samples. Shorter is better; raise kP to shorten them."
      >
        <RecoveryBars history={history} />
      </Panel>
    </Box>
  );
}

// A box with a title and a line about what kind of chart it holds.
function Panel({ title, about, columns, children }: { title: string; about: string; columns: number; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, gridColumn: { xs: 'auto', md: `span ${columns}` } }}>
      <Typography variant="h6">{title}</Typography>
      <Typography variant="body2" color="text.secondary">
        {about}
      </Typography>
      {children}
    </Paper>
  );
}
