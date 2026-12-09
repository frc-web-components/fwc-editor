import Box from '@mui/material/Box';
import { Gyro } from '@frc-web-components/react/components/Gyro';
import { useNTValue } from '@frc-web-components/robot-react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

/** Robot heading in degrees. */
export function HeadingPanel() {
  const [heading = 0] = useNTValue<number>(TOPICS.heading);

  return (
    <Panel title="Heading">
      <Box sx={{ display: 'flex', justifyContent: 'center' }}>
        <Gyro value={heading} precision={1} style={{ width: 240, height: 240 }} />
      </Box>
    </Panel>
  );
}
