import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useSendableChooser } from '@frc-web-components/react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

/**
 * The autonomous routine picker, for a SendableChooser put on SmartDashboard with
 * SmartDashboard.putData("Auto Chooser", chooser). `selected` is the routine picked here
 * and `active` the one the robot will run, so they differ until the robot gets the pick.
 */
export function AutoChooserPanel() {
  const auto = useSendableChooser(TOPICS.autoChooser);
  const ready = auto.active === auto.selected;

  return (
    <Panel title="Autonomous">
      {auto.exists ? (
        <TextField
          select
          fullWidth
          size="small"
          value={auto.options.includes(auto.selected) ? auto.selected : ''}
          onChange={(e) => auto.setSelected(e.target.value)}
          color={ready ? 'success' : 'warning'}
          focused
          helperText={ready ? '✓ The robot is ready to run this' : `The robot is still set to ${auto.active || 'nothing'}`}
          slotProps={{ htmlInput: { 'aria-label': 'Autonomous routine' } }}
        >
          {auto.options.map((option) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </TextField>
      ) : (
        <Typography color="textSecondary">
          No chooser at <code>{TOPICS.autoChooser}</code>
        </Typography>
      )}
    </Panel>
  );
}
