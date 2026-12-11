import { useEffect, useRef, useState } from 'react';

// Robot data arrives one value at a time, but a chart draws a list of values. useHistory
// keeps that list: rate times a second it calls read() and remembers what came back, for
// the last few seconds.
//
//   const history = useHistory(() => ({ speed: readSpeed(), voltage: readVoltage() }));
//
//   history.time            [0.05, 0.10, 0.15, ...]  when each sample was taken, in seconds
//   history.values.speed    [1200, 1250, null, ...]  null where read() gave back undefined
//   history.latest.speed    the newest value
//
// Every list in values lines up with time, so they can share a chart's x axis.

/** One sample: a number, or undefined when there isn't one yet, for each name. */
export type Sample = Record<string, number | undefined>;

export interface History<S extends Sample> {
  /** When each sample was taken, in seconds since the page opened. */
  time: number[];
  /** Each value's samples, in the same order as time. A value read() hasn't given yet isn't here. */
  values: Partial<Record<keyof S, (number | null)[]>>;
  /** The newest sample. */
  latest: Partial<S>;
  /** When the newest sample was taken. */
  now: number;
}

export interface HistoryOptions {
  /** How many seconds of samples to keep. */
  seconds?: number;
  /** How many samples to take each second. */
  rate?: number;
  /** Stop taking samples, so the charts hold still. */
  paused?: boolean;
}

export function useHistory<S extends Sample>(read: () => S, { seconds = 10, rate = 20, paused = false }: HistoryOptions = {}) {
  // The newest read function, so passing a new one each render doesn't restart the timer.
  const readRef = useRef(read);
  readRef.current = read;

  const [start] = useState(() => performance.now());
  const [history, setHistory] = useState<History<S>>(() => ({
    time: [],
    values: {} as History<S>['values'],
    latest: {},
    now: 0,
  }));

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      const now = (performance.now() - start) / 1000;
      const sample = readRef.current();
      setHistory((old) => {
        // Forget samples older than `seconds`.
        let first = 0;
        while (first < old.time.length && old.time[first] < now - seconds) first++;

        const values = {} as History<S>['values'];
        const names = new Set<keyof S>([...Object.keys(old.values), ...Object.keys(sample)]);
        for (const name of names) {
          // A value read() didn't give before has nulls for the samples before this one.
          const kept = old.values[name]?.slice(first) ?? old.time.slice(first).map(() => null);
          values[name] = [...kept, sample[name] ?? null];
        }
        return { time: [...old.time.slice(first), now], values, latest: sample, now };
      });
    }, 1000 / rate);
    return () => clearInterval(timer);
  }, [seconds, rate, paused, start]);

  return history;
}
