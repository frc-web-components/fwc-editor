import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { convertUnit, FieldElement, fieldConfigs } from '@frc-web-components/robot-react';
import { formatLength, usePlan } from './usePlan';

/**
 * A card on the field next to the selected waypoint or start pose, to set its heading
 * or delete it. It's an example of FieldElement, which puts ordinary React content at
 * a point on the field and keeps it there as the field is resized or turned.
 */
export function SelectionPopover() {
  const selected = usePlan((s) => s.selected);
  const start = usePlan((s) => s.start);
  const waypoints = usePlan((s) => s.waypoints);
  const view = usePlan((s) => s.view);
  const game = usePlan((s) => s.game);
  const { select, updateStart, updateWaypoint, removeWaypoint } = usePlan.getState();

  const index = selected?.kind === 'waypoint' ? waypoints.findIndex((w) => w.id === selected.id) : -1;
  const pose = selected?.kind === 'start' ? start : waypoints[index];
  if (!selected || !pose) return null;

  // Open the card toward the middle of the field, so it isn't cut off at the edge.
  const config = fieldConfigs.find((c) => c.game === game) ?? fieldConfigs[0];
  const fieldWidth = convertUnit(config.size[1], config.unit, 'm');
  const nearTop = pose.y > fieldWidth / 2 !== view.flipped;

  const setHeading = (heading: number) =>
    selected.kind === 'start' ? updateStart({ heading }) : updateWaypoint(selected.id, { heading });

  return (
    // anchor="bottom" puts the card's bottom edge on the point (and "top" its top edge),
    // and the offset moves it clear of the marker. With no `rotation`, it stays upright
    // when the field is flipped.
    <FieldElement x={pose.x} y={pose.y} anchor={nearTop ? 'top' : 'bottom'} offset={[0, nearTop ? 22 : -22]} id="popover">
      <Paper elevation={8} sx={{ p: 1.5, width: 230 }}>
        <Stack direction="row" sx={{ alignItems: 'center', mb: 0.5 }}>
          <Typography variant="subtitle2" sx={{ flex: 1 }}>
            {selected.kind === 'start' ? 'Start' : `Waypoint ${index + 1}`}
          </Typography>
          <IconButton size="small" aria-label="Close" onClick={() => select(null)}>
            ✕
          </IconButton>
        </Stack>
        <Typography variant="body2" color="textSecondary">
          x {formatLength(pose.x, view.units)}, y {formatLength(pose.y, view.units)}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1 }}>
          Heading {Math.round(pose.heading)}°
        </Typography>
        <Slider
          size="small"
          min={-180}
          max={180}
          step={5}
          value={Math.round(pose.heading)}
          onChange={(_, value) => setHeading(value as number)}
          aria-label="Heading"
        />
        {selected.kind === 'waypoint' && (
          <Button size="small" color="error" onClick={() => removeWaypoint(selected.id)}>
            Delete waypoint
          </Button>
        )}
      </Paper>
    </FieldElement>
  );
}
