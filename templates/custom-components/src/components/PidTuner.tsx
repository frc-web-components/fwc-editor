import { usePidController } from '@frc-web-components/react';
import { NumberInput } from './NumberInput';

/** Boxes to change a WPILib PIDController's gains and setpoint, and its error as a bar. */
export function PidTuner({ topic }: { topic: string }) {
  const pid = usePidController(topic);

  if (!pid.exists) return <p>No PID controller at {topic}</p>;

  const error = pid.error ?? 0;
  // How much of the bar to fill: an error of 90 or more fills half of it.
  const percent = Math.min(Math.abs(error) / 90, 1) * 50;

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 6, alignItems: 'center' }}>
        {/* setValues changes the values you give it, and leaves the rest as they are. */}
        <span>P</span>
        <NumberInput label="P" value={pid.p} onChange={(p) => pid.setValues({ p })} />
        <span>I</span>
        <NumberInput label="I" value={pid.i} onChange={(i) => pid.setValues({ i })} />
        <span>D</span>
        <NumberInput label="D" value={pid.d} onChange={(d) => pid.setValues({ d })} />
        <span>Setpoint</span>
        <NumberInput label="Setpoint" value={pid.setpoint} onChange={(setpoint) => pid.setValues({ setpoint })} />
      </div>

      <p style={{ margin: '10px 0 4px', fontVariantNumeric: 'tabular-nums' }}>Error: {error.toFixed(1)}</p>
      {/* The bar starts in the middle, and goes right for a positive error and left for a negative one. */}
      <div style={{ position: 'relative', height: 14, background: '#e6e9ed', borderRadius: 4 }}>
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${error < 0 ? 50 - percent : 50}%`,
            width: `${percent}%`,
            background: Math.abs(error) < 3 ? 'limegreen' : 'darkorange',
          }}
        />
      </div>
    </div>
  );
}
