import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { fieldConfigs } from '@frc-web-components/robot-react';
import { usePlan, type ViewSettings } from './usePlan';

/** The field to show and how to show it. */
export function ViewControls() {
  const game = usePlan((s) => s.game);
  const view = usePlan((s) => s.view);
  const { setGame, setView } = usePlan.getState();

  return (
    <>
      <TextField select size="small" label="Field" value={game} onChange={(e) => setGame(e.target.value)} sx={{ minWidth: 140 }}>
        {fieldConfigs.map((c) => (
          <MenuItem key={c.game} value={c.game}>
            {c.game}
          </MenuItem>
        ))}
      </TextField>
      <FormControlLabel
        control={<Switch size="small" checked={view.showGrid} onChange={(e) => setView({ showGrid: e.target.checked })} />}
        label="Grid"
      />
      <FormControlLabel
        control={<Switch size="small" checked={view.flipped} onChange={(e) => setView({ flipped: e.target.checked })} />}
        label="Red side view"
      />
      <ToggleButtonGroup
        size="small"
        exclusive
        value={view.units}
        onChange={(_, units: ViewSettings['units'] | null) => units && setView({ units })}
        aria-label="Units"
      >
        <ToggleButton value="m">m</ToggleButton>
        <ToggleButton value="ft">ft</ToggleButton>
      </ToggleButtonGroup>
    </>
  );
}
