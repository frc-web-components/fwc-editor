import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import { useNTValue } from '@frc-web-components/react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

/** The voltages at the ends of the battery bar. */
const EMPTY = 8;
const FULL = 13;

function Battery() {
  const [voltage = 0] = useNTValue<number>(TOPICS.batteryVoltage);
  const percent = Math.min(100, Math.max(0, ((voltage - EMPTY) / (FULL - EMPTY)) * 100));
  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="body2" color="textSecondary">
          Battery
        </Typography>
        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {voltage.toFixed(2)} V
        </Typography>
      </Box>
      <LinearProgress
        variant="determinate"
        value={percent}
        color={voltage < 11 ? 'error' : voltage < 12 ? 'warning' : 'success'}
        aria-label="Battery"
        sx={{ height: 20, borderRadius: 1 }}
      />
    </Box>
  );
}

/** A light that's green while a boolean topic is true. */
function Indicator({ label, topic }: { label: string; topic: string }) {
  const [on = false] = useNTValue<boolean>(topic);
  return (
    <Box sx={{ textAlign: 'center' }}>
      <Box role="img" aria-label={`${label}: ${on ? 'on' : 'off'}`} sx={{ height: 46, borderRadius: 1, bgcolor: on ? 'success.main' : 'action.selected' }} />
      <Typography variant="caption" color="textSecondary">
        {label}
      </Typography>
    </Box>
  );
}

/** Battery voltage and the robot's on/off indicators. */
export function RobotStatusPanel() {
  return (
    <Panel title="Robot">
      <Battery />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5, mt: 3 }}>
        {TOPICS.indicators.map((i) => (
          <Indicator key={i.key} label={i.label} topic={i.key} />
        ))}
      </Box>
    </Panel>
  );
}
