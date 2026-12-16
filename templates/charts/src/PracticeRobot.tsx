import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Slider from '@mui/material/Slider';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { FlywheelCharts } from './FlywheelCharts';
import { PRACTICE_TABLE, usePracticeFlywheel } from './practice/usePracticeFlywheel';
import type { Gains } from './practice/usePracticeFlywheel';

// A practice flywheel to tune while the charts show what it does. Open
// practice/usePracticeFlywheel.ts to see how it works.
//
// Things to try:
//   1. Set a target speed. The wheel doesn't get there: kV is too low.
//   2. Hold it at two or three different speeds for a few seconds each. The scatter plot
//      works out kS and kV from them. Put those in below: now it reaches the target.
//   3. Shoot a few times. The bar chart shows how long it takes to get back up to speed.
//      Raise kP (try 0.002, then 0.01) and shoot again: the bars get shorter, and the
//      line chart shows the voltage jumping up harder after each shot.
export function PracticeRobot() {
  const flywheel = usePracticeFlywheel();
  const { gains, setGains } = flywheel;

  function setGain(name: keyof Gains, text: string) {
    const value = Number(text);
    if (text !== '' && Number.isFinite(value)) setGains({ ...gains, [name]: value });
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center', mb: 2 }}>
        <Box sx={{ width: 300 }}>
          <Typography gutterBottom>Target speed: {flywheel.target} rpm</Typography>
          <Slider value={flywheel.target} min={0} max={5000} step={250} marks onChange={(_, value) => flywheel.setTarget(value as number)} />
        </Box>
        <Button variant="contained" onClick={flywheel.shoot}>
          Shoot
        </Button>
        {/* defaultValue, not value, so you can type "0.00" on the way to "0.002". */}
        <TextField label="kS (V)" size="small" defaultValue={gains.kS} onChange={(e) => setGain('kS', e.target.value)} />
        <TextField label="kV (V per rpm)" size="small" defaultValue={gains.kV} onChange={(e) => setGain('kV', e.target.value)} />
        <TextField label="kP (V per rpm)" size="small" defaultValue={gains.kP} onChange={(e) => setGain('kP', e.target.value)} />
      </Box>

      <FlywheelCharts table={PRACTICE_TABLE} />
    </Box>
  );
}
