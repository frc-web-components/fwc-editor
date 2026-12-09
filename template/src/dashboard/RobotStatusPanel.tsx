import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { BooleanBox } from '@frc-web-components/react/components/BooleanBox';
import { VoltageView } from '@frc-web-components/react/components/VoltageView';
import { useNTValue } from '@frc-web-components/robot-react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

function Indicator({ label, topic }: { label: string; topic: string }) {
  const [value = false] = useNTValue<boolean>(topic);
  return (
    <Box sx={{ textAlign: 'center' }}>
      <BooleanBox value={value} trueColor="#43a047" falseColor="#3a3f47" style={{ width: '100%', height: 56, borderRadius: 8 }} />
      <Typography variant="caption" color="textSecondary">
        {label}
      </Typography>
    </Box>
  );
}

/** Battery voltage and the robot's on/off indicators. */
export function RobotStatusPanel() {
  const [voltage = 0] = useNTValue<number>(TOPICS.batteryVoltage);

  return (
    <Panel title="Robot">
      <Typography variant="body2" color="textSecondary">
        Battery
      </Typography>
      <VoltageView value={voltage} min={8} max={13} numTickMarks={6} style={{ width: '100%' }} />

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5, mt: 3 }}>
        {TOPICS.indicators.map((i) => (
          <Indicator key={i.key} label={i.label} topic={i.key} />
        ))}
      </Box>
    </Panel>
  );
}
