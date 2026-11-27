import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import { AlertsPanel } from './dashboard/AlertsPanel';
import { AutoChooserPanel } from './dashboard/AutoChooserPanel';
import { ConnectionBar } from './dashboard/ConnectionBar';
import { FieldPanel } from './dashboard/FieldPanel';
import { HeadingPanel } from './dashboard/HeadingPanel';
import { MatchPanel } from './dashboard/MatchPanel';
import { RobotStatusPanel } from './dashboard/RobotStatusPanel';
import { useRobotConnection } from './dashboard/useRobotConnection';

export default function App() {
  useRobotConnection();

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <ConnectionBar />
      <Box component="main" sx={{ p: 2, flex: 1 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 8 }}>
            <MatchPanel />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <AutoChooserPanel />
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}>
            <FieldPanel />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <RobotStatusPanel />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <HeadingPanel />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 8 }}>
            <AlertsPanel />
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
}
