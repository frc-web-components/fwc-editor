import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import {
  useWpilibWsConnection,
  useWpilibWsDevice,
  type DriverStationPayload,
  type RobotMode,
} from '@frc-web-components/react';
import { Panel } from './Panel';
import { AUTO_SECONDS, TELEOP_SECONDS, usePracticeMatch } from './usePracticeMatch';

const MODES: { value: RobotMode; label: string }[] = [
  { value: 1, label: 'Autonomous' },
  { value: 2, label: 'Teleoperated' },
  { value: 3, label: 'Test' },
];

const STATIONS = ['red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3'] as const;

/** Enables and disables the robot program, like the FRC Driver Station. */
export function DriverStationPanel() {
  const { isConnected } = useWpilibWsConnection();
  const [ds, sendDs] = useWpilibWsDevice('DriverStation');
  const match = usePracticeMatch();

  // The robot program only reads driver station changes sent with '>new_data'.
  const send = (data: DriverStationPayload) => sendDs({ ...data, '>new_data': true });

  const enabled = ds?.['>enabled'] === true;
  const estopped = ds?.['>estop'] === true;
  const robotMode = ds?.['>robotMode'];

  // The mode to enable in. It follows the simulator's when that changes, such as
  // from the simulator's own window.
  const [mode, setMode] = useState<RobotMode>(2);
  useEffect(() => {
    if (robotMode === 1 || robotMode === 2 || robotMode === 3) setMode(robotMode);
  }, [robotMode]);

  // As on the real driver station, changing the mode disables the robot.
  const changeMode = (value: RobotMode) => {
    setMode(value);
    send({ '>robotMode': value, ...(enabled && { '>enabled': false }) });
  };

  const disable = () => {
    if (match.period) match.stop();
    else send({ '>enabled': false });
  };

  const [gameData, setGameData] = useState('');
  const station = ds?.['>station'];

  const modeLabel = MODES.find((m) => m.value === robotMode)?.label ?? 'No mode';
  const status = !isConnected ? 'Not connected' : estopped ? 'Emergency stopped' : enabled ? `Enabled: ${modeLabel}` : 'Disabled';
  const matchLength = match.period === 'autonomous' ? AUTO_SECONDS : TELEOP_SECONDS;

  return (
    <Panel title="Driver Station">
      <Stack spacing={2}>
        <Typography variant="h5" color={estopped ? 'error' : enabled ? 'success' : 'textPrimary'}>
          {status}
        </Typography>

        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={mode}
          disabled={!isConnected || match.period !== null}
          onChange={(_, value: RobotMode | null) => value !== null && changeMode(value)}
          aria-label="Robot mode"
        >
          {MODES.map((m) => (
            <ToggleButton key={m.value} value={m.value}>
              {m.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Stack direction="row" spacing={1}>
          <Button
            fullWidth
            variant={enabled ? 'outlined' : 'contained'}
            color="success"
            disabled={!isConnected || enabled || estopped || match.period !== null}
            onClick={() => send({ '>robotMode': mode, '>enabled': true })}
          >
            Enable
          </Button>
          <Button fullWidth variant={enabled ? 'contained' : 'outlined'} color="error" disabled={!isConnected || !enabled} onClick={disable}>
            Disable
          </Button>
        </Stack>

        {estopped ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => send({ '>estop': false })}>
                Clear
              </Button>
            }
          >
            Emergency stopped. A real robot must be restarted; here you can clear it.
          </Alert>
        ) : (
          <Button
            variant="outlined"
            color="error"
            disabled={!isConnected}
            onClick={() => {
              if (match.period) match.stop();
              send({ '>estop': true, '>enabled': false });
            }}
          >
            Emergency stop
          </Button>
        )}

        <Stack spacing={1}>
          <Typography variant="overline" color="textSecondary">
            Practice match
          </Typography>
          {match.period ? (
            <>
              <Typography>
                {match.period === 'autonomous' ? 'Autonomous' : 'Teleoperated'}: {Math.ceil(match.timeLeft)} s left
              </Typography>
              <LinearProgress variant="determinate" value={(100 * match.timeLeft) / matchLength} />
              <Button variant="outlined" onClick={match.stop}>
                Stop match
              </Button>
            </>
          ) : (
            <Button variant="outlined" disabled={!isConnected || estopped} onClick={match.start}>
              Start a {AUTO_SECONDS} s + {TELEOP_SECONDS} s match
            </Button>
          )}
        </Stack>

        <Stack direction="row" spacing={1}>
          <TextField
            select
            size="small"
            label="Station"
            value={station && station !== 'unknown' ? station : ''}
            disabled={!isConnected}
            onChange={(e) => send({ '>station': e.target.value as DriverStationPayload['>station'] })}
            sx={{ minWidth: 110 }}
          >
            {STATIONS.map((s) => (
              <MenuItem key={s} value={s}>
                {s.startsWith('red') ? `Red ${s.slice(3)}` : `Blue ${s.slice(4)}`}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="Game data"
            value={gameData}
            disabled={!isConnected}
            onChange={(e) => setGameData(e.target.value)}
            onBlur={() => send({ '>game_data': gameData })}
            onKeyDown={(e) => e.key === 'Enter' && send({ '>game_data': gameData })}
            fullWidth
          />
        </Stack>
      </Stack>
    </Panel>
  );
}
