import { useEffect, useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useNTConnection } from '../store/useNetworktables';
import { getRobotAddress } from '../store/nt4/client/utils';
import { parseTeamNumber, useConnectionSettings, type ConnectionMode } from '../store/useConnectionSettings';

/** Title bar with the simulation/robot switch, the team number and the connection status. */
export function ConnectionBar() {
  const { mode, teamNumber, setMode, setTeamNumber } = useConnectionSettings();
  const { isConnected, address } = useNTConnection();

  // The team number is applied on Enter or blur, not on every keystroke, so the
  // client doesn't try to connect to each partial number.
  const [draft, setDraft] = useState(teamNumber?.toString() ?? '');
  useEffect(() => setDraft(teamNumber?.toString() ?? ''), [teamNumber]);
  const draftTeam = parseTeamNumber(draft);
  const draftInvalid = draft.trim() !== '' && draftTeam === null;

  // Entering a new team number switches to that robot.
  const applyTeam = () => {
    if (draftTeam === null || draftTeam === teamNumber) return;
    setTeamNumber(draftTeam);
    setMode('robot');
  };

  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Toolbar sx={{ gap: 2, flexWrap: 'wrap', py: 1 }}>
        <Typography variant="h6" component="h1" sx={{ flexGrow: 1 }}>
          FRC Dashboard
        </Typography>

        <ToggleButtonGroup
          size="small"
          exclusive
          value={mode}
          onChange={(_, value: ConnectionMode | null) => value && setMode(value)}
          aria-label="Robot to connect to"
        >
          <ToggleButton value="simulation">Simulation</ToggleButton>
          {/* Robot mode needs a team number to know the roboRIO's address. */}
          <ToggleButton value="robot" disabled={teamNumber === null}>
            Robot
          </ToggleButton>
        </ToggleButtonGroup>

        <TextField
          size="small"
          label="Team"
          placeholder="e.g. 254"
          value={draft}
          error={draftInvalid}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={applyTeam}
          onKeyDown={(e) => e.key === 'Enter' && applyTeam()}
          sx={{ width: 110 }}
          slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 5 } }}
        />

        <Chip
          color={isConnected ? 'success' : 'warning'}
          variant={isConnected ? 'filled' : 'outlined'}
          label={`${isConnected ? 'Connected to' : 'Connecting to'} ${getRobotAddress(address)}`}
        />
      </Toolbar>
    </AppBar>
  );
}
