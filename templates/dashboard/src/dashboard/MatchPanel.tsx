import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { useNTValue } from '@frc-web-components/robot-react';
import { allianceColors } from '../theme';
import { Panel } from './Panel';
import { TOPICS } from './topics';

const MATCH_TYPES = ['', 'Practice', 'Qualification', 'Elimination'];

// Bits of the FMSControlData word published by WPILib's DriverStation.
const CONTROL = { enabled: 0x01, auto: 0x02, test: 0x04, eStop: 0x08, fmsAttached: 0x10, dsAttached: 0x20 };

function robotState(control: number): { label: string; color: 'default' | 'success' | 'info' | 'warning' | 'error' } {
  if (control & CONTROL.eStop) return { label: 'E-Stopped', color: 'error' };
  if (!(control & CONTROL.enabled)) return { label: 'Disabled', color: 'default' };
  if (control & CONTROL.auto) return { label: 'Autonomous', color: 'info' };
  if (control & CONTROL.test) return { label: 'Test', color: 'warning' };
  return { label: 'Teleop', color: 'success' };
}

function formatMatchTime(seconds: number): string {
  if (seconds < 0) return '--:--';
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Match number, alliance, robot mode and time left, from /FMSInfo. */
export function MatchPanel() {
  const key = (name: string) => `${TOPICS.fmsInfo}/${name}`;
  const [eventName = ''] = useNTValue<string>(key('EventName'));
  const [matchType = 0] = useNTValue<number>(key('MatchType'));
  const [matchNumber = 0] = useNTValue<number>(key('MatchNumber'));
  const [isRed = false] = useNTValue<boolean>(key('IsRedAlliance'));
  const [station = 0] = useNTValue<number>(key('StationNumber'));
  const [control = 0] = useNTValue<number>(key('FMSControlData'));
  const [gameMessage = ''] = useNTValue<string>(key('GameSpecificMessage'));
  const [matchTime = -1] = useNTValue<number>(TOPICS.matchTime);

  const alliance = isRed ? allianceColors.red : allianceColors.blue;
  const state = robotState(control);
  const matchLabel = MATCH_TYPES[matchType] ? `${MATCH_TYPES[matchType]} ${matchNumber}` : 'No match';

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
          <Typography color="textSecondary">{eventName || 'No event'}</Typography>
        </Box>
        <Typography variant="h2" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }} aria-label="Match time">
          {formatMatchTime(matchTime)}
        </Typography>
      </Box>

      <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', rowGap: 1 }}>
        <Chip label={state.label} color={state.color} />
        <Chip
          label={`${isRed ? 'Red' : 'Blue'} ${station || '-'}`}
          sx={{ bgcolor: alliance, color: '#fff', fontWeight: 600 }}
        />
        <Chip label="FMS" variant="outlined" color={control & CONTROL.fmsAttached ? 'success' : 'default'} />
        <Chip label="Driver Station" variant="outlined" color={control & CONTROL.dsAttached ? 'success' : 'default'} />
        {gameMessage && <Chip label={`Game data: ${gameMessage}`} variant="outlined" />}
      </Stack>
    </Panel>
  );
}
