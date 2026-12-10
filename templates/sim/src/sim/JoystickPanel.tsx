import { useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { NumberBar, useWpilibWsDevice } from '@frc-web-components/react';
import { Panel } from './Panel';
import { gamepadsSupported, KEYBOARD_HELP, useJoystickInput, type JoystickSource } from './useJoystickInput';

/** Joystick 0, from the keyboard or a gamepad. */
export function JoystickPanel() {
  const [source, setSource] = useState<JoystickSource>('keyboard');
  const { state, gamepadName } = useJoystickInput(source, 0);

  // What the robot program sends back, such as rumble.
  const [joystick] = useWpilibWsDevice('Joystick', 0);
  const rumble = Math.max(joystick?.['<rumble_left'] ?? 0, joystick?.['<rumble_right'] ?? 0);

  return (
    <Panel title="Joystick 0">
      <Stack spacing={2}>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={source}
          onChange={(_, value: JoystickSource | null) => value && setSource(value)}
          aria-label="Joystick input"
        >
          <ToggleButton value="off">Off</ToggleButton>
          <ToggleButton value="keyboard">Keyboard</ToggleButton>
          <ToggleButton value="gamepad" disabled={!gamepadsSupported}>
            Gamepad
          </ToggleButton>
        </ToggleButtonGroup>

        {source === 'gamepad' && (
          <Typography variant="body2" color="textSecondary">
            {gamepadName ?? 'Plug in a gamepad and press one of its buttons.'}
          </Typography>
        )}
        {!gamepadsSupported && (
          <Typography variant="body2" color="textSecondary">
            Browsers only let a page read gamepads when it's served over https or from localhost.
          </Typography>
        )}

        <Stack spacing={0.5}>
          {state.axes.map((value, i) => (
            <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="body2" sx={{ width: 52 }}>
                Axis {i}
              </Typography>
              <NumberBar value={value} numTickMarks={0} style={{ flex: 1, width: 'auto' }} />
            </Stack>
          ))}
        </Stack>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {state.buttons.map((pressed, i) => (
            <Box
              key={i}
              sx={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                fontSize: 13,
                bgcolor: pressed ? 'primary.main' : 'action.selected',
                color: pressed ? 'primary.contrastText' : 'text.primary',
              }}
            >
              {i + 1}
            </Box>
          ))}
          <Typography variant="body2" sx={{ alignSelf: 'center', ml: 1 }}>
            POV: {state.povs[0] === -1 ? '—' : `${state.povs[0]}°`}
          </Typography>
        </Box>

        {rumble > 0 && <Typography color="warning">Rumbling</Typography>}

        {source === 'keyboard' && (
          <Box component="table" sx={{ fontSize: 13, color: 'text.secondary', '& td': { pr: 2 } }}>
            <tbody>
              {KEYBOARD_HELP.map(([keys, what]) => (
                <tr key={keys}>
                  <td>
                    <b>{keys}</b>
                  </td>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        )}
      </Stack>
    </Panel>
  );
}
