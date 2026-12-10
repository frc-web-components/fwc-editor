import { useEffect } from 'react';
import { useWpilibWsConnection, useWpilibWsDevice } from '@frc-web-components/react';
import { Light } from './Light';
import { PushButton } from './PushButton';

// This page talks to your robot program while it runs in the simulator.
//
// Try it:
//   1. Put the robot code below in your robot project (WPILib 2027, Java).
//   2. Turn on the simulator's WebSocket server. In build.gradle, add:
//        wpi.sim.addWebsocketsServer().defaultEnabled = true
//   3. Start the robot program in simulation. This page connects by itself.
//   4. Press Enable, then hold down the button. The light turns on!
//
//   import org.wpilib.framework.TimedRobot;
//   import org.wpilib.hardware.discrete.DigitalInput;
//   import org.wpilib.hardware.discrete.DigitalOutput;
//
//   public class Robot extends TimedRobot {
//     // The button on this page is plugged into port 0 ...
//     private final DigitalInput button = new DigitalInput(0);
//     // ... and the light on this page is plugged into port 1.
//     private final DigitalOutput light = new DigitalOutput(1);
//
//     // Runs over and over while the robot is enabled.
//     @Override
//     public void teleopPeriodic() {
//       light.set(button.get()); // Light on while the button is pressed.
//     }
//   }

export default function App() {
  // Whether we're connected to the simulator, and functions to connect and disconnect.
  const { isConnected, connect, disconnect } = useWpilibWsConnection();

  // Connect when the page opens, and disconnect when it closes.
  // If the simulator isn't running yet, it keeps trying until it is.
  useEffect(() => {
    connect();
    return disconnect;
  }, [connect, disconnect]);

  // The driver station is what turns the robot on and off.
  // driverStation holds what we know about it, such as whether the robot is enabled.
  // sendToDriverStation changes it.
  const [driverStation, sendToDriverStation] = useWpilibWsDevice('DriverStation');
  const enabled = driverStation?.['>enabled'] === true;

  function enable() {
    sendToDriverStation({
      '>robotMode': 2, // 2 is teleoperated: the robot program runs teleopPeriodic.
      '>enabled': true,
      '>new_data': true, // The robot program only looks at driver station changes sent with this.
    });
  }

  function disable() {
    sendToDriverStation({ '>enabled': false, '>new_data': true });
  }

  if (!isConnected) {
    return (
      <div>
        <h1>Simulation Basics</h1>
        <p>Waiting for the simulator... Start your robot program in simulation.</p>
        <p>(Open App.tsx to see how to set it up.)</p>
      </div>
    );
  }

  return (
    <div>
      <h1>Simulation Basics</h1>

      <p>The robot is {enabled ? 'enabled' : 'disabled'}.</p>
      {enabled ? <button onClick={disable}>Disable</button> : <button onClick={enable}>Enable</button>}

      <h2>Button</h2>
      <p>Your robot program reads this from port 0. Open PushButton.tsx to see how.</p>
      <PushButton />

      <h2>Light</h2>
      <p>Your robot program turns this on and off on port 1. Open Light.tsx to see how.</p>
      <Light />
    </div>
  );
}
