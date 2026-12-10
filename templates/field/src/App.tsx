import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import { ConnectionBar } from './planner/ConnectionBar';
import { FieldView } from './planner/FieldView';
import { Panel } from './planner/Panel';
import { HelpPanel, RoutePanel } from './planner/RoutePanel';
import { useRobotConnection } from './planner/useRobotConnection';
import { ViewControls } from './planner/ViewControls';

export default function App() {
  useRobotConnection();

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <ConnectionBar />
      <Box component="main" sx={{ p: 2, flex: 1 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Panel title="Field" actions={<ViewControls />}>
              <FieldView />
            </Panel>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Stack spacing={2}>
              <RoutePanel />
              <HelpPanel />
            </Stack>
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
}
