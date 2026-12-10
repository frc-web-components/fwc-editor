import { useEffect } from 'react';
import { useWpilibWsConnection, useWpilibWsValue } from '@frc-web-components/react';

// A button for the robot program. It acts like a real button plugged into
// digital port 0 (DIO 0): in robot code, new DigitalInput(0).get() is true
// while you hold it down.
export function PushButton() {
  // pressed is what port 0 reads right now.
  // setPressed sends a new value to the simulator.
  // '<>value' is the name the simulator gives a digital port's value.
  const [pressed, setPressed] = useWpilibWsValue('DIO', 0, '<>value');

  // When the page connects, let go of the button, so it starts out not pressed.
  const { isConnected } = useWpilibWsConnection();
  useEffect(() => {
    if (isConnected) {
      setPressed(false);
    }
  }, [isConnected, setPressed]);

  return (
    <button
      // Pressed while the mouse button (or your finger) is down on it.
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      style={{
        width: 180,
        height: 80,
        fontSize: 18,
        background: pressed ? 'limegreen' : 'lightgray',
      }}
    >
      {pressed ? 'Pressed!' : 'Press and hold'}
    </button>
  );
}
