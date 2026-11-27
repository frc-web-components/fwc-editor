import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useShallow } from 'zustand/react/shallow';
import { Field, FieldPath, FieldRobot } from '@frc-web-components/react/components/Field';
import { useNTValue } from '../store/useNetworktables';
import useNt4Store from '../store/useNt4Store';
import { Panel } from './Panel';
import { TOPICS } from './topics';

// The Field component loads its image from ./field-images/<image> relative to the
// page; the images are in public/field-images.

const OBJECT_COLORS = ['#ffa726', '#ab47bc', '#26c6da', '#d4e157', '#ec407a'];

/** Names of the objects in a Field2d ("Robot", "Trajectory", ...), without metadata like ".type". */
function useFieldObjects(fieldKey: string): string[] {
  const prefix = fieldKey + '/';
  return useNt4Store(
    useShallow((s) =>
      Object.keys(s.topics)
        .filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
        .map((k) => k.slice(prefix.length))
        .filter((name) => !name.startsWith('.'))
        .sort(),
    ),
  );
}

/** One Field2d object. Each pose is [x meters, y meters, rotation degrees]. */
function FieldObject({ name, color }: { name: string; color: string }) {
  const [poses = []] = useNTValue<number[]>(`${TOPICS.field}/${name}`);
  if (poses.length < 3) return null;
  if (name === 'Robot') return <FieldRobot pose={poses.slice(0, 3)} color="#e0e0e0" />;
  if (poses.length === 3) return <FieldRobot pose={[...poses]} color={color} opacity={0.6} />;
  return <FieldPath poses={[...poses]} color={color} />;
}

/** The robot's position on the field, from a WPILib Field2d. */
export function FieldPanel() {
  const objects = useFieldObjects(TOPICS.field);

  return (
    <Panel title="Field">
      <Box sx={{ position: 'relative' }}>
        <Field game={TOPICS.fieldGame} unit="m" rotationUnit="deg" style={{ width: '100%', aspectRatio: '2 / 1', display: 'block' }}>
          {objects.map((name, i) => (
            <FieldObject key={name} name={name} color={OBJECT_COLORS[i % OBJECT_COLORS.length]} />
          ))}
        </Field>
        {objects.length === 0 && (
          <Typography color="text.secondary" variant="body2" sx={{ mt: 1 }}>
            No Field2d at <code>{TOPICS.field}</code>
          </Typography>
        )}
      </Box>
    </Panel>
  );
}
