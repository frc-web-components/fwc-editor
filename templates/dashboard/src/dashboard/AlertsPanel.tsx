import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAlerts } from '@frc-web-components/react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

/** Errors, warnings and infos from WPILib's Alert class (the default "Alerts" group). */
export function AlertsPanel() {
  const { errors, warnings, infos } = useAlerts(TOPICS.alerts);
  const alerts = [
    ...errors.map((text) => ({ severity: 'error' as const, text })),
    ...warnings.map((text) => ({ severity: 'warning' as const, text })),
    ...infos.map((text) => ({ severity: 'info' as const, text })),
  ];

  return (
    <Panel title="Alerts">
      <Stack spacing={1}>
        {alerts.map(({ severity, text }, i) => (
          <Alert key={i} severity={severity} variant="outlined">
            {text}
          </Alert>
        ))}
      </Stack>
      {alerts.length === 0 && <Typography color="textSecondary">No alerts</Typography>}
    </Panel>
  );
}
