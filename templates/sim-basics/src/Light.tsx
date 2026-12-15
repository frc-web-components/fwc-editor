import { useWpilibWsValue } from '@frc-web-components/react';

// A light the robot program controls. It acts like a real light plugged into
// digital port 1 (DIO 1): in robot code, new DigitalOutput(1).set(true) turns it on.
export function Light() {
  // on is what the robot program last set port 1 to.
  // We only read it, so we don't need the second thing useWpilibWsValue gives back.
  const [on] = useWpilibWsValue('DIO', 1, '<>value');

  return (
    <div
      style={{
        width: 120,
        height: 120,
        display: 'grid',
        placeItems: 'center',
        fontSize: 24,
        // Gold when the light is on, and gray when it's off.
        background: on ? 'gold' : 'dimgray',
      }}
    >
      {on ? 'On' : 'Off'}
    </div>
  );
}
