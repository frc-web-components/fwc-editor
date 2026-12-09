import Typography from '@mui/material/Typography';
import { SendableChooser } from '@frc-web-components/react/components/SendableChooser';
import { useNTValue } from '@frc-web-components/robot-react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

/**
 * The autonomous routine picker, for a SendableChooser put on SmartDashboard with
 * SmartDashboard.putData("Auto Chooser", chooser). Picking an option publishes it
 * to the chooser's "selected" topic; the robot echoes it back as "active".
 */
export function AutoChooserPanel() {
  const key = (name: string) => `${TOPICS.autoChooser}/${name}`;
  const [options = []] = useNTValue<string[]>(key('options'));
  const [defaultOption = ''] = useNTValue<string>(key('default'));
  const [active = ''] = useNTValue<string>(key('active'));
  const [selected, setSelected] = useNTValue<string>(key('selected'));

  return (
    <Panel title="Autonomous">
      {options.length === 0 ? (
        <Typography color="textSecondary">
          No chooser at <code>{TOPICS.autoChooser}</code>
        </Typography>
      ) : (
        <SendableChooser
          label=""
          options={[...options]}
          default={defaultOption}
          active={active}
          selected={selected || active || defaultOption}
          onchange={(e: Event) => setSelected((e as CustomEvent<{ selected: string }>).detail.selected)}
          style={{ width: '100%' }}
        />
      )}
    </Panel>
  );
}
