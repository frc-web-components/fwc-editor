import { useNTValue } from '@frc-web-components/react';

/** A light that's on while a boolean topic is true. */
export function StatusLight({ topic, label, color = 'limegreen' }: { topic: string; label: string; color?: string }) {
  const [on = false] = useNTValue<boolean>(topic);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: on ? color : '#c3c9d0',
          boxShadow: on ? `0 0 8px ${color}` : 'none',
        }}
      />
      {label}: {on ? 'yes' : 'no'}
    </div>
  );
}
