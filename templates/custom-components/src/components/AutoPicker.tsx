import { useSendableChooser } from '@frc-web-components/react';

/** Buttons to pick the autonomous routine, from a WPILib SendableChooser. */
export function AutoPicker({ topic }: { topic: string }) {
  const auto = useSendableChooser(topic);

  if (!auto.exists) return <p>No chooser at {topic}</p>;

  return (
    <div>
      <div style={{ display: 'grid', gap: 6 }}>
        {auto.options.map((option) => {
          const selected = option === auto.selected;
          return (
            <button
              key={option}
              aria-pressed={selected}
              onClick={() => auto.setSelected(option)}
              style={{
                padding: 10,
                fontSize: 15,
                textAlign: 'left',
                borderRadius: 6,
                border: selected ? '2px solid #1565c0' : '2px solid #d5d9de',
                background: selected ? '#e3f0fd' : 'white',
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
      {/* selected is what was picked here. active is what the robot will run. */}
      <p style={{ margin: '8px 0 0', color: auto.active === auto.selected ? 'green' : 'orangered' }}>
        {auto.active === auto.selected ? 'The robot is ready.' : `The robot is still set to ${auto.active}.`}
      </p>
    </div>
  );
}
