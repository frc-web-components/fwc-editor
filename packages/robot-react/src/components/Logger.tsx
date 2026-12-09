import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-logger {
  display: inline-block;
  width: 500px;
  height: 400px;
  font-family: monospace;
  font-size: 14px;
}
.fwc-logger-container {
  width: 100%;
  height: 100%;
  margin: 0;
  background: rgba(0, 0, 0, 0.8);
  overflow: auto;
  padding: 5px 7px;
  box-sizing: border-box;
}
.fwc-logger-title {
  color: #afa;
  font-weight: bold;
  margin-bottom: 1.2em;
}
.fwc-logger-time {
  color: #999;
  float: left;
}
.fwc-logger-message {
  overflow-wrap: break-word;
  margin-left: 6em;
}
.fwc-logger-line::after {
  content: '';
  display: block;
  clear: both;
}
`;

export type LogLevel = 'debug' | 'info' | 'success' | 'warning' | 'error';

const LEVELS: LogLevel[] = ['debug', 'info', 'success', 'warning', 'error'];

const COLORS: Record<LogLevel, string> = {
  debug: '#fff',
  info: '#fff',
  success: '#3EFF45',
  warning: '#FFC53E',
  error: '#FF3E3E',
};

interface LogLine {
  id: number;
  time: string;
  message: string;
  level: LogLevel;
}

function timeNow(): string {
  return new Date().toString().match(/([01]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]/)?.[0] ?? '';
}

export interface LoggerProps extends StyleProps {
  /** The name in the header line. */
  title?: string;
  /** The most lines kept. Older lines are dropped. */
  maxLogCount?: number;
  /** A debug message. Each new value is added as a line. */
  debug?: string;
  /** An info message. Each new value is added as a line. */
  info?: string;
  /** A success message. Each new value is added as a line. */
  success?: string;
  /** A warning message. Each new value is added as a line. */
  warning?: string;
  /** An error message. Each new value is added as a line. */
  error?: string;
  /** The lowest level shown. Messages below it are ignored. */
  level?: LogLevel;
  /** Stop adding lines. */
  disabled?: boolean;
}

/** A scrolling log. Each time one of the message props changes, its new value is added as a line. */
export function Logger({
  title = 'Robot Logger',
  maxLogCount = 1000,
  debug = '',
  info = '',
  success = '',
  warning = '',
  error = '',
  level = 'info',
  disabled = false,
  className,
  style,
}: LoggerProps) {
  useStyles('logger', css);
  const [startedAt] = useState(() => new Date().toString());
  const [lines, setLines] = useState<LogLine[]>([]);
  const nextId = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const settings = useRef({ level, disabled, maxLogCount });
  settings.current = { level, disabled, maxLogCount };

  const log = (message: string, lineLevel: LogLevel) => {
    const { level: minLevel, disabled: isDisabled, maxLogCount: max } = settings.current;
    if (!message || isDisabled || LEVELS.indexOf(lineLevel) < LEVELS.indexOf(minLevel)) return;
    const container = containerRef.current;
    stickToBottom.current = !container || container.scrollTop > container.scrollHeight - container.clientHeight - 5;
    const time = timeNow();
    const added = String(message)
      .split(/\r\n|\r|\n/)
      .map((text) => ({ id: nextId.current++, time, message: text, level: lineLevel }));
    setLines((prev) => prev.concat(added).slice(-Math.max(0, max)));
  };

  useEffect(() => log(debug, 'debug'), [debug]);
  useEffect(() => log(info, 'info'), [info]);
  useEffect(() => log(success, 'success'), [success]);
  useEffect(() => log(warning, 'warning'), [warning]);
  useEffect(() => log(error, 'error'), [error]);

  useEffect(() => {
    setLines((prev) => prev.slice(-Math.max(0, maxLogCount)));
  }, [maxLogCount]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container && stickToBottom.current) container.scrollTop = container.scrollHeight;
  }, [lines]);

  return (
    <div className={cx('fwc-logger', className)} style={style}>
      <div ref={containerRef} className="fwc-logger-container">
        <div className="fwc-logger-title">{`===== ${title} - Logger started at ${startedAt} =====`}</div>
        <div style={{ color: disabled ? '#444' : '#fff' }}>
          {lines.map((line) => (
            <div key={line.id} className="fwc-logger-line">
              <div className="fwc-logger-time">{`${line.time} `}</div>
              <div className="fwc-logger-message" style={{ color: disabled ? undefined : COLORS[line.level] }}>
                {line.message || '[empty]'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Logger;
