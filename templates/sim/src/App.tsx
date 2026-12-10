import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import { ConnectionBar } from './sim/ConnectionBar';
import { DriverStationPanel } from './sim/DriverStationPanel';
import { HardwarePanel } from './sim/HardwarePanel';
import { HelpPanel } from './sim/HelpPanel';
import { JoystickPanel } from './sim/JoystickPanel';
import { useSimConnection } from './sim/useSimConnection';

export default function App() {
  useSimConnection();

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <ConnectionBar />
      <Box component="main" sx={{ p: 2, flex: 1 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 5, lg: 4 }}>
            <Stack spacing={2}>
              <DriverStationPanel />
              <JoystickPanel />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 7, lg: 8 }}>
            <Stack spacing={2}>
              <HardwarePanel />
              <HelpPanel />
            </Stack>
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
}
