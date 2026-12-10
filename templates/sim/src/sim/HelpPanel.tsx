import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Panel } from './Panel';

/** How to connect the dashboard to a robot program running in the simulator. */
export function HelpPanel() {
  return (
    <Panel title="Setup">
      <Box component="ol" sx={{ m: 0, pl: 2.5, '& li': { mb: 1 }, typography: 'body2' }}>
        <li>
          Turn on the simulator's WebSocket server. In your robot project's <code>build.gradle</code>, add:
          <Box component="pre" sx={{ my: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1, overflowX: 'auto' }}>
            wpi.sim.addWebsocketsServer().defaultEnabled = true
          </Box>
        </li>
        <li>Start the robot program in simulation. The dashboard connects by itself, and reconnects when you restart it.</li>
        <li>Enable the robot, or start a practice match, and drive with the keyboard or a gamepad.</li>
      </Box>
      <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
        The simulator talks to one page at a time: close other copies of this dashboard first. While a real FRC Driver
        Station is connected to the simulator, the simulator ignores this page's driver station and joystick.
      </Typography>
    </Panel>
  );
}
