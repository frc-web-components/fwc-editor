import { useEffect, useState } from 'react';
import { parseTeamNumber, useNTConnection, useScheduler, useSchedulerTopic } from '@frc-web-components/react';
import { SchedulerView } from './SchedulerView';
import type { ViewOptions } from './SchedulerView';

// Shows your robot's commands v3 scheduler, read from NetworkTables.
//
// The scheduler isn't published by itself. Either log it with Epilogue, by keeping it in
// a field of your @Logged Robot class (it shows up at /Telemetry/Robot/scheduler):
//
//   @Logged
//   public class Robot extends TimedRobot {
//     private final Scheduler scheduler = Scheduler.getDefault();
//     ...
//     public void robotPeriodic() {
//       scheduler.run();
//       Epilogue.update(this);
//     }
//   }
//
// or log it yourself every loop (it shows up at /Telemetry/Scheduler):
//
//   public void robotPeriodic() {
//     Scheduler.getDefault().run();
//     Telemetry.log("Scheduler", Scheduler.getDefault());
//   }
//
// Its NetworkTables type is proto:wpi.proto.ProtobufScheduler, and useScheduler() finds
// it by that type wherever it is.

export function YourRobot({ options }: { options: ViewOptions }) {
  // The robot to connect to: 'localhost' is a robot program running in simulation on
  // this computer, and a team number is that team's robot.
  const [address, setAddress] = useState('localhost');
  const { isConnected, connect, disconnect } = useNTConnection();
  useEffect(() => {
    connect(address);
    return disconnect;
  }, [address, connect, disconnect]);

  // The topic to read. Left blank, useScheduler reads the first scheduler it finds.
  const [topic, setTopic] = useState('');
  const found = useSchedulerTopic();
  const scheduler = useScheduler(topic);

  return (
    <div>
      <p>
        <label>
          Team number{' '}
          <input
            placeholder="Blank for simulation"
            // Connect when you press Enter or click away, not on every key, so it
            // doesn't try to connect to "2" and "25" on the way to "254".
            onBlur={(e) => setAddress(String(parseTeamNumber(e.target.value) ?? 'localhost'))}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </label>{' '}
        {isConnected ? `Connected to ${address}.` : `Connecting to ${address}...`}
      </p>
      <p>
        <label>
          Topic <input value={topic} placeholder={found ?? 'Found by itself'} onChange={(e) => setTopic(e.target.value)} />
        </label>{' '}
        {isConnected && !scheduler && 'No scheduler yet. Open YourRobot.tsx to see how to publish it.'}
      </p>

      <SchedulerView scheduler={scheduler} options={options} />
    </div>
  );
}
