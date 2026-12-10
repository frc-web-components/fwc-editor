import { BooleanBox, useWpilibWsValue } from '@frc-web-components/react';

// A light the robot program controls. It acts like a real light plugged into
// digital port 1 (DIO 1): in robot code, new DigitalOutput(1).set(true) turns it on.
export function Light() {
  // on is what the robot program last set port 1 to.
  // We only read it, so we don't need the second thing useWpilibWsValue gives back.
  const [on] = useWpilibWsValue('DIO', 1, '<>value');

  // BooleanBox is a box that's one color when its value is true and another when it's false.
  return (
    <BooleanBox
      value={on}
      trueColor="gold"
      falseColor="dimgray"
      label={on ? 'On' : 'Off'}
      style={{ width: 120, height: 120, fontSize: 24 }}
    />
  );
}
