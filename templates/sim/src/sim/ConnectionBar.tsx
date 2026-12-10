import { useEffect, useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useWpilibWsConnection } from '@frc-web-components/react';
import { DEFAULT_PORT, parseAddress, useSimAddress } from './useSimConnection';

/** Title bar with the simulator's address and the connection status. */
export function ConnectionBar() {
  const { hostname, port, setAddress } = useSimAddress();
  const { isConnected } = useWpilibWsConnection();
  const current = port === DEFAULT_PORT ? hostname : `${hostname}:${port}`;

  // The address is applied on Enter or blur, not on every keystroke, so the
  // client doesn't try to connect to each partial address.
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);
  const parsed = parseAddress(draft);

  const apply = () => {
    if (parsed) setAddress(parsed.hostname, parsed.port);
    else setDraft(current);
  };

  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Toolbar sx={{ gap: 2, flexWrap: 'wrap', py: 1 }}>
        <Typography variant="h6" component="h1" sx={{ flexGrow: 1 }}>
          Simulator Dashboard
        </Typography>

        <TextField
          size="small"
          label="Simulator"
          placeholder="localhost"
          value={draft}
          error={!parsed}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => e.key === 'Enter' && apply()}
          sx={{ width: 180 }}
        />

        <Chip
          color={isConnected ? 'success' : 'warning'}
          variant={isConnected ? 'filled' : 'outlined'}
          label={isConnected ? 'Connected' : 'Waiting for the simulator'}
        />
      </Toolbar>
    </AppBar>
  );
}
