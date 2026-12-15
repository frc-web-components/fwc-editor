import { useEffect, useRef, useState } from 'react';
import type { ProtobufScheduler } from '../../nt4/SchedulerProto.js';
import { cx, niceTicks, useAnimationFrame, useStyles } from '../util.js';
import type { StyleProps } from '../util.js';
import { mechanismUses } from '../../hooks/useScheduler.js';

const css = `
.fwc-command-timeline {
  display: block;
  font-family: sans-serif;
  font-size: 13px;
  color: var(--frc-command-timeline-text-color, currentColor);
}
.fwc-command-timeline-row {
  display: flex;
  align-items: stretch;
}
.fwc-command-timeline-label {
  flex: 0 0 var(--frc-command-timeline-label-width, 120px);
  padding-right: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 26px;
}
.fwc-command-timeline-track {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 26px;
  overflow: hidden;
  border-bottom: 1px solid var(--frc-command-timeline-line-color, rgba(127, 127, 127, 0.25));
}
.fwc-command-timeline-grid {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--frc-command-timeline-line-color, rgba(127, 127, 127, 0.25));
}
.fwc-command-timeline-bar {
  position: absolute;
  top: 3px;
  bottom: 3px;
  min-width: 2px;
  box-sizing: border-box;
  padding: 0 4px;
  border-radius: 3px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 20px;
  color: white;
}
.fwc-command-timeline-bar.fwc-default {
  background: var(--frc-command-timeline-default-color, rgba(127, 127, 127, 0.35));
  color: inherit;
}
.fwc-command-timeline-axis .fwc-command-timeline-track {
  height: 18px;
  border-bottom: none;
  overflow: visible;
}
.fwc-command-timeline-tick {
  position: absolute;
  top: 2px;
  transform: translateX(-50%);
  font-size: 11px;
  opacity: 0.7;
  white-space: nowrap;
}
.fwc-command-timeline-empty {
  opacity: 0.6;
}
`;

/** One command's time on one mechanism. */
interface Segment {
  /** Which run of which command: a new run starts a new segment. */
  key: string;
  name: string;
  /** The command it ran inside of, at the top. */
  root?: string;
  isDefault: boolean;
  /** In seconds, from performance.now(). */
  start: number;
  end: number;
  /** Still running at the last update. */
  open: boolean;
}

/** The lane for commands with no requirements that nothing else started. */
const NO_MECHANISM = '';

/** Bar colors, dark enough for white text, handed out in the order commands first show up. */
const COLORS = ['#1f77b4', '#d62728', '#2ca02c', '#9467bd', '#e8710a', '#8c564b', '#c2378f', '#138d9c', '#6b7a1f'];

const seconds = () => performance.now() / 1000;

export interface CommandTimelineProps extends StyleProps {
  /** The scheduler, from useScheduler or a topic of type proto:wpi.proto.ProtobufScheduler. */
  scheduler?: ProtobufScheduler;
  /** How many seconds of history to show. */
  viewTime?: number;
  /** The mechanisms to show first, in this order, even before a command uses them. Others follow by name. */
  mechanisms?: readonly string[];
  /** Leave out mechanisms' default commands, which run whenever nothing else is using the mechanism. */
  hideDefaultCommands?: boolean;
  /** Stop scrolling, to look at what happened. Changes are still recorded. */
  paused?: boolean;
}

/**
 * Which command each mechanism of a commands v3 robot ran, over the last few seconds:
 * one row per mechanism, one bar per command. Commands that need no mechanisms and that
 * nothing else started, such as a routine that only runs other commands, get a row of
 * their own. A bar has the color of the command at the top of the group it runs in, so the
 * parts of one routine share a color across mechanisms. The history starts when the
 * component does, and is only as fine as the scheduler's updates.
 */
export function CommandTimeline({
  scheduler,
  viewTime = 10,
  mechanisms = [],
  hideDefaultCommands = false,
  paused = false,
  className,
  style,
}: CommandTimelineProps) {
  useStyles('command-timeline', css);
  const lanes = useRef(new Map<string, Segment[]>());
  const pausedAt = useRef<number | null>(null);
  const colors = useRef(new Map<string, string>());
  const colorOf = (name: string) => {
    let color = colors.current.get(name);
    if (!color) colors.current.set(name, (color = COLORS[colors.current.size % COLORS.length]));
    return color;
  };
  const [, setFrame] = useState(0);

  if (paused && pausedAt.current === null) pausedAt.current = seconds();
  if (!paused) pausedAt.current = null;

  // Each scheduler update extends the bars of commands still running, ends the others
  // and starts new ones.
  useEffect(() => {
    const now = seconds();
    const current = new Map<string, Omit<Segment, 'start' | 'end' | 'open'>>();
    if (scheduler) {
      for (const use of mechanismUses(scheduler)) {
        if (!use.command) continue;
        current.set(use.mechanism, { key: String(use.command.id), name: use.command.name, root: use.root?.name, isDefault: use.idle });
      }
      const loose = scheduler.runningCommands.filter((c) => c.parentId === undefined && c.requirements.length === 0);
      if (loose.length) {
        current.set(NO_MECHANISM, {
          key: loose.map((c) => c.id).join(','),
          name: loose.map((c) => c.name).join(' + '),
          isDefault: false,
        });
      }
    }

    for (const [lane, segments] of lanes.current) {
      const last = segments[segments.length - 1];
      if (!last?.open) continue;
      last.end = now;
      if (current.get(lane)?.key !== last.key) last.open = false;
    }
    for (const [lane, command] of current) {
      let segments = lanes.current.get(lane);
      if (!segments) lanes.current.set(lane, (segments = []));
      const last = segments[segments.length - 1];
      if (!(last?.open && last.key === command.key)) segments.push({ ...command, start: now, end: now, open: true });
    }

    // Forget what has scrolled out of view, unless paused on it.
    if (pausedAt.current === null) {
      for (const [lane, segments] of lanes.current) {
        const kept = segments.filter((s) => s.open || s.end >= now - viewTime - 1);
        if (kept.length) lanes.current.set(lane, kept);
        else lanes.current.delete(lane);
      }
    }
  }, [scheduler, viewTime]);

  useAnimationFrame(() => {
    if (!paused) setFrame((f) => (f + 1) % 1e6);
  });

  const end = pausedAt.current ?? seconds();
  const start = end - viewTime;
  const percent = (t: number) => `${((t - start) / viewTime) * 100}%`;
  const width = (from: number, to: number) => `${((to - from) / viewTime) * 100}%`;

  const others = [...lanes.current.keys()].filter((lane) => lane !== NO_MECHANISM && !mechanisms.includes(lane)).sort();
  const order = [...mechanisms, ...others, ...(lanes.current.has(NO_MECHANISM) ? [NO_MECHANISM] : [])];
  const rows = order.map((lane) => {
    const segments = (lanes.current.get(lane) ?? []).filter(
      (s) => (s.open ? end : s.end) >= start && s.start <= end && !(hideDefaultCommands && s.isDefault),
    );
    return { lane, segments };
  });
  const ticks = niceTicks(-viewTime, 0, Math.max(2, Math.min(10, Math.round(viewTime))));

  return (
    <div className={cx('fwc-command-timeline', className)} style={style}>
      {rows.length === 0 && (
        <div className="fwc-command-timeline-empty">{scheduler ? 'No commands yet' : 'No scheduler yet'}</div>
      )}
      {rows.map(({ lane, segments }) => (
        <div key={lane} className="fwc-command-timeline-row">
          <div className="fwc-command-timeline-label" title={lane || 'No mechanism'}>
            {lane || <em>No mechanism</em>}
          </div>
          <div className="fwc-command-timeline-track">
            {ticks.map((tick) => (
              <div key={tick} className="fwc-command-timeline-grid" style={{ left: percent(end + tick) }} />
            ))}
            {segments.map((s) => {
              const from = Math.max(s.start, start);
              const to = Math.min(s.open ? end : s.end, end);
              const inside = s.root && s.root !== s.name ? ` (in ${s.root})` : '';
              return (
                <div
                  key={`${s.key}@${s.start}`}
                  className={cx('fwc-command-timeline-bar', s.isDefault && 'fwc-default')}
                  style={{ left: percent(from), width: width(from, to), background: s.isDefault ? undefined : colorOf(s.root ?? s.name) }}
                  title={`${s.name}${inside}, ${((s.open ? end : s.end) - s.start).toFixed(1)} s`}
                >
                  {s.name}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {rows.length > 0 && (
        <div className="fwc-command-timeline-row fwc-command-timeline-axis">
          <div className="fwc-command-timeline-label" />
          <div className="fwc-command-timeline-track">
            {ticks.map((tick) => (
              <span key={tick} className="fwc-command-timeline-tick" style={{ left: percent(end + tick) }}>
                {tick === 0 ? 'now' : `${String(tick).replace('-', '−')} s`}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
