import { NetworkAlerts } from '@frc-web-components/react/components/NetworkAlerts';
import { useNTValue } from '@frc-web-components/robot-react';
import { Panel } from './Panel';
import { TOPICS } from './topics';

/** Errors, warnings and infos from WPILib's Alert class (the default "Alerts" group). */
export function AlertsPanel() {
  const key = (name: string) => `${TOPICS.alerts}/${name}`;
  const [errors = []] = useNTValue<string[]>(key('errors'));
  const [warnings = []] = useNTValue<string[]>(key('warnings'));
  const [infos = []] = useNTValue<string[]>(key('infos'));

  return (
    <Panel title="Alerts">
      <NetworkAlerts hideTitle errors={[...errors]} warnings={[...warnings]} infos={[...infos]} style={{ width: '100%' }} />
    </Panel>
  );
}
