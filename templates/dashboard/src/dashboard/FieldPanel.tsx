import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Field, FieldPath, FieldRobot, useField2d } from '@frc-web-components/react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

// The Field component loads its image from ./field-images/<image> relative to the
// page; the images are in public/field-images.

const OBJECT_COLORS = ['#ffa726', '#ab47bc', '#26c6da', '#d4e157', '#ec407a'];

/** The robot's position on the field, from a WPILib Field2d. Each pose is [x meters, y meters, degrees]. */
export function FieldPanel() {
  const { exists, robot, objects } = useField2d(TOPICS.field);

  return (
    <Panel title="Field">
      <Box sx={{ position: 'relative' }}>
        <Field game={TOPICS.fieldGame} unit="m" rotationUnit="deg" style={{ display: 'flex', width: '100%', height: 'auto', aspectRatio: '2 / 1' }}>
          {/* An object with one pose is drawn as a robot, and one with more as a path. */}
          {objects.map(({ name, poses }, i) => {
            const color = OBJECT_COLORS[i % OBJECT_COLORS.length];
            return poses.length === 1 ? (
              <FieldRobot key={name} pose={poses[0]} color={color} opacity={0.6} />
            ) : (
              <FieldPath key={name} poses={poses} color={color} />
            );
          })}
          {robot && <FieldRobot pose={robot} color="#e0e0e0" />}
        </Field>
        {!exists && (
          <Typography color="textSecondary" variant="body2" sx={{ mt: 1 }}>
            No Field2d at <code>{TOPICS.field}</code>
          </Typography>
        )}
      </Box>
    </Panel>
  );
}
