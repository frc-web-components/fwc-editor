import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useNTConnection } from '@frc-web-components/robot-react';
import { Panel } from './Panel';
import { TOPICS } from './topics';
import { formatLength, formatPose, usePlan, useUnsent } from './usePlan';

/** The route as a list: reorder or delete waypoints, see its length, and send it to the robot. */
export function RoutePanel() {
  const start = usePlan((s) => s.start);
  const waypoints = usePlan((s) => s.waypoints);
  const selected = usePlan((s) => s.selected);
  const units = usePlan((s) => s.view.units);
  const sent = usePlan((s) => s.sent);
  const unsent = useUnsent();
  const { select, removeWaypoint, reorderWaypoint, clear, send } = usePlan.getState();
  const { isConnected } = useNTConnection();

  const route = [start, ...waypoints];
  const length = route.slice(1).reduce((total, p, i) => total + Math.hypot(p.x - route[i].x, p.y - route[i].y), 0);

  return (
    <Panel title="Route">
      <List dense disablePadding sx={{ mx: -1 }}>
        <ListItemButton selected={selected?.kind === 'start'} onClick={() => select({ kind: 'start' })}>
          <ListItemText primary="Start" secondary={formatPose(start, units)} />
        </ListItemButton>
        {waypoints.map((w, i) => (
          <ListItem
            key={w.id}
            disablePadding
            secondaryAction={
              <Stack direction="row">
                <IconButton size="small" aria-label="Earlier" disabled={i === 0} onClick={() => reorderWaypoint(w.id, -1)}>
                  ↑
                </IconButton>
                <IconButton size="small" aria-label="Later" disabled={i === waypoints.length - 1} onClick={() => reorderWaypoint(w.id, 1)}>
                  ↓
                </IconButton>
                <IconButton size="small" aria-label="Delete" onClick={() => removeWaypoint(w.id)}>
                  ✕
                </IconButton>
              </Stack>
            }
          >
            <ListItemButton
              selected={selected?.kind === 'waypoint' && selected.id === w.id}
              onClick={() => select({ kind: 'waypoint', id: w.id })}
            >
              <ListItemText primary={`Waypoint ${i + 1}`} secondary={formatPose(w, units)} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
      {waypoints.length === 0 && (
        <Typography variant="body2" color="textSecondary" sx={{ my: 1 }}>
          No waypoints yet. Click the field to add one.
        </Typography>
      )}

      <Typography variant="body2" sx={{ mt: 1 }}>
        Length {formatLength(length, units)}
      </Typography>

      <Stack direction="row" sx={{ mt: 2, gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button variant="contained" onClick={send} disabled={!isConnected}>
          Send to robot
        </Button>
        <Button color="error" onClick={() => confirm('Delete every waypoint?') && clear()} disabled={waypoints.length === 0}>
          Clear
        </Button>
        <Box sx={{ flex: 1 }} />
        {sent !== null && <Chip size="small" color={unsent ? 'warning' : 'success'} label={unsent ? 'Changed since sent' : 'Sent'} />}
      </Stack>
      <Typography variant="caption" color="textSecondary" component="p" sx={{ mt: 1 }}>
        {isConnected ? (
          <>
            Publishes <code>{TOPICS.startPose}</code> and <code>{TOPICS.waypoints}</code>.
          </>
        ) : (
          'Connect to a robot or the simulator to send the route.'
        )}
      </Typography>
    </Panel>
  );
}

/** What you can do on the field. */
export function HelpPanel() {
  return (
    <Panel title="Using the field">
      <Typography variant="body2" component="ul" sx={{ pl: 2, m: 0, '& li': { mb: 0.5 } }}>
        <li>Click the field to add a waypoint to the end of the route.</li>
        <li>Click the path to add a waypoint between two others.</li>
        <li>Drag a waypoint or the blue start robot to move it.</li>
        <li>Click either to set its heading; double-click or right-click a waypoint to delete it.</li>
        <li>
          Point at the robot to see its pose, read from <code>{TOPICS.robotPose}</code>. Its trail shows where it has driven.
        </li>
      </Typography>
    </Panel>
  );
}
