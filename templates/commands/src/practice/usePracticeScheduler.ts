import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProtobufScheduler } from '@frc-web-components/react';
import { DEFAULT_COMMANDS } from './commands';
import { PracticeScheduler } from './PracticeScheduler';
import type { PracticeCommand } from './PracticeScheduler';

const seconds = () => performance.now() / 1000;

/**
 * Runs the practice scheduler the way a robot program does: one run every 20 ms. Returns
 * what it's running, as useScheduler does for a real robot, and functions to start and
 * cancel commands.
 */
export function usePracticeScheduler() {
  const scheduler = useRef<PracticeScheduler | null>(null);
  scheduler.current ??= new PracticeScheduler(DEFAULT_COMMANDS);
  const [snapshot, setSnapshot] = useState<ProtobufScheduler>();
  // What the last command we started did, as a sentence.
  const [message, setMessage] = useState('');

  useEffect(() => {
    const loop = setInterval(() => {
      scheduler.current!.run(seconds());
      setSnapshot(scheduler.current!.snapshot());
    }, 20);
    return () => clearInterval(loop);
  }, []);

  const schedule = useCallback((command: PracticeCommand) => {
    setMessage(scheduler.current!.schedule(command, seconds()));
  }, []);

  const cancelAll = useCallback(() => {
    scheduler.current!.cancelAll();
    setMessage('Canceled every command. The default commands start again.');
  }, []);

  return { scheduler: snapshot, message, schedule, cancelAll };
}
