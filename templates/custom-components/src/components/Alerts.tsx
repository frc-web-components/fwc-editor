import { useAlerts } from '@frc-web-components/react';

const box = { margin: '0 0 6px', padding: 8, borderRadius: 4 };

/** The robot's active alerts, from WPILib's Alert class. The worst are first. */
export function Alerts({ topic }: { topic: string }) {
  const { errors, warnings, infos } = useAlerts(topic);

  return (
    <div>
      {errors.map((text) => (
        <p key={text} style={{ ...box, background: '#fdd8d8' }}>
          ❌ {text}
        </p>
      ))}
      {warnings.map((text) => (
        <p key={text} style={{ ...box, background: '#fff0c2' }}>
          ⚠️ {text}
        </p>
      ))}
      {infos.map((text) => (
        <p key={text} style={{ ...box, background: '#e3f0fd' }}>
          ℹ️ {text}
        </p>
      ))}
      {errors.length + warnings.length + infos.length === 0 && <p>No alerts</p>}
    </div>
  );
}
