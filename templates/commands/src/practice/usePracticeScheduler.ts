import { useCallback, useEffect, useRef, useState } from 'react';
import { SCHEDULER_PROTO_TYPE, useNt4Store } from '@frc-web-components/react';
import { DEFAULT_COMMANDS } from './commands';
import { PracticeScheduler } from './PracticeScheduler';
import type { PracticeCommand } from './PracticeScheduler';

const seconds = () => performance.now() / 1000;

/** Where Telemetry.log("Scheduler", Scheduler.getDefault()) publishes it on a real robot. */
const TOPIC = '/Telemetry/Scheduler';

/**
 * Runs the practice scheduler the way a robot program does: one run every 20 ms. Each time
 * it publishes what it's running to mock NetworkTables data, where useScheduler finds it
 * like a real robot's. Returns functions to start and cancel commands.
 */
export function usePracticeScheduler() {
  const scheduler = useRef<PracticeScheduler | null>(null);
  scheduler.current ??= new PracticeScheduler(DEFAULT_COMMANDS);
  // What the last command we started did, as a sentence.
  const [message, setMessage] = useState('');

  useEffect(() => {
    const robot = useNt4Store.mock();
    const loop = setInterval(() => {
      scheduler.current!.run(seconds());
      robot.set(TOPIC, scheduler.current!.snapshot(), SCHEDULER_PROTO_TYPE);
    }, 20);
    return () => {
      clearInterval(loop);
      robot.stop();
    };
  }, []);

  const schedule = useCallback((command: PracticeCommand) => {
    setMessage(scheduler.current!.schedule(command, seconds()));
  }, []);

  const cancelAll = useCallback(() => {
    scheduler.current!.cancelAll();
    setMessage('Canceled every command. The default commands start again.');
  }, []);

  return { message, schedule, cancelAll };
}
