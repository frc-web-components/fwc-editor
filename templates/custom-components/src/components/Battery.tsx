import { useNTValue } from '@frc-web-components/react';

/** The battery's voltage as a bar that turns yellow, then red, as it gets low. */
export function Battery({ topic }: { topic: string }) {
  // The topic's latest value. It's 0 until the robot publishes it.
  const [voltage = 0] = useNTValue<number>(topic);

  return (
    <div>
      <div style={{ fontSize: 28, fontVariantNumeric: 'tabular-nums' }}>{voltage.toFixed(1)} V</div>
      <meter value={voltage} min={8} low={11} high={12} optimum={13} max={13} style={{ width: '100%', height: 24 }} />
    </div>
  );
}
