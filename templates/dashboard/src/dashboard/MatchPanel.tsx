import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { useDriverStation, useNTValue, type DriverStationState } from '@frc-web-components/react';
import { allianceColors } from '../theme';
import { Panel } from './Panel';
import { TOPICS } from './topics';

const MATCH_TYPES = { none: '', practice: 'Practice', qualification: 'Qualification', elimination: 'Elimination' };

const MODES = {
  autonomous: { label: 'Autonomous', color: 'info' },
  teleoperated: { label: 'Teleop', color: 'success' },
  test: { label: 'Test', color: 'warning' },
} as const;

function robotState({ emergencyStopped, enabled, mode }: DriverStationState) {
  if (emergencyStopped) return { label: 'E-Stopped', color: 'error' } as const;
  if (!enabled) return { label: 'Disabled', color: 'default' } as const;
  return MODES[mode];
}

function formatMatchTime(seconds: number): string {
  if (seconds < 0) return '--:--';
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Match number, alliance, robot mode and time left. WPILib publishes all but the time by itself. */
export function MatchPanel() {
  const match = useDriverStation();
  const [matchTime = -1] = useNTValue<number>(TOPICS.matchTime);

  const alliance = allianceColors[match.alliance ?? 'unknown'];
  const state = robotState(match);
  const matchLabel = match.matchType === 'none' ? 'No match' : `${MATCH_TYPES[match.matchType]} ${match.matchNumber}`;

  return (
    <Panel title="Match">
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
          p: 2,
          borderRadius: 1,
          borderLeft: 6,
          borderColor: alliance,
          bgcolor: alpha(alliance, 0.12),
        }}
      >
        <Box>
          <Typography variant="h4" component="p">
            {matchLabel}
          </Typography>
          <Typography color="textSecondary">{match.eventName || 'No event'}</Typography>
        </Box>
        <Typography variant="h2" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }} aria-label="Match time">
          {formatMatchTime(matchTime)}
        </Typography>
      </Box>

      <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', rowGap: 1 }}>
        <Chip label={state.label} color={state.color} />
        <Chip
          label={match.alliance ? `${match.alliance === 'red' ? 'Red' : 'Blue'} ${match.station || '-'}` : 'No alliance'}
          sx={{ bgcolor: alliance, color: '#fff', fontWeight: 600 }}
        />
        <Chip label="FMS" variant="outlined" color={match.fmsAttached ? 'success' : 'default'} />
        <Chip label="Driver Station" variant="outlined" color={match.dsAttached ? 'success' : 'default'} />
        {match.gameData && <Chip label={`Game data: ${match.gameData}`} variant="outlined" />}
      </Stack>
    </Panel>
  );
}
