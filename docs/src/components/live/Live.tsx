import { isValidElement, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { usePrismTheme } from '@docusaurus/theme-common';
import { Highlight } from 'prism-react-renderer';
import Editor from 'react-simple-code-editor';
import type { FromSandbox, ToSandbox, Topic } from '../../../live/protocol';
import { TopicsTable } from './TopicsTable';
import type { Sliders } from './TopicsTable';
import styles from './Live.module.css';

interface LiveProps {
  /** The example: one tsx code block. It shows the block's default export, or the last component it exports. */
  children: ReactNode;
  /** The NetworkTables topics the example starts with, as useNt4Store.mock() takes them. */
  topics?: Record<string, unknown>;
  /** Numbers to show a slider for, with its range, by topic. For a struct's field, add its path: "/Robot/pose/rotation/value". */
  sliders?: Sliders;
}

/** The text of the code block in an MDX page. */
function codeOf(node: ReactNode): string | undefined {
  if (typeof node === 'string') return node.trim() ? node : undefined;
  if (Array.isArray(node)) return node.map(codeOf).find((code) => code !== undefined);
  return isValidElement<{ children?: ReactNode }>(node) ? codeOf(node.props.children) : undefined;
}

/** How tall an example can get before it scrolls. */
const MAX_HEIGHT = 640;

/**
 * A code block readers can edit, with what it shows below it, and the mock NetworkTables
 * data it reads, which they can edit too. In MDX:
 *
 *   <Live topics={{ '/SmartDashboard/Speed': 3 }} sliders={{ '/SmartDashboard/Speed': [0, 5] }}>
 *
 *   ```tsx
 *   export function Speed() { ... }
 *   ```
 *
 *   </Live>
 */
export function Live({ children, topics = {}, sliders }: LiveProps) {
  const original = (codeOf(children) ?? '').trimEnd();
  const [code, setCode] = useState(original);
  const [published, setPublished] = useState<Topic[]>([]);
  const [height, setHeight] = useState(80);
  // The sandbox starts in the browser only, once the page can hear from it.
  const [inBrowser, setInBrowser] = useState(false);
  const [changed, setChanged] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const src = useBaseUrl('/live/index.html');

  // What to run when the sandbox is ready, which can be after the first changes.
  const latest = useRef({ code, topics });
  latest.current = { code, topics };

  const send = useCallback((message: ToSandbox) => frame.current?.contentWindow?.postMessage(message, '*'), []);

  useEffect(() => {
    const onMessage = (e: MessageEvent<FromSandbox>) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      if (e.data.type === 'ready') send({ type: 'run', ...latest.current });
      else if (e.data.type === 'topics') setPublished(e.data.topics);
      else if (e.data.type === 'height') setHeight(e.data.height);
    };
    window.addEventListener('message', onMessage);
    setInBrowser(true);
    return () => window.removeEventListener('message', onMessage);
  }, [send]);

  // Runs the code once the reader stops typing.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const edit = (newCode: string) => {
    setCode(newCode);
    setChanged(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => send({ type: 'run', code: newCode }), 300);
  };

  const reset = () => {
    clearTimeout(timer.current);
    setCode(original);
    setChanged(false);
    send({ type: 'run', code: original, topics });
  };

  return (
    <div className={styles.live}>
      <div className={styles.bar}>
        <span>Live example: edit the code or the data</span>
        <button type="button" className={styles.reset} onClick={reset} disabled={!changed}>
          Reset
        </button>
      </div>
      <CodeEditor code={code} onChange={edit} />
      <div className={styles.result}>
        <div className={styles.preview}>
          {inBrowser && (
            <iframe
              ref={frame}
              src={src}
              title="What the example shows"
              // No access to this page or its storage.
              sandbox="allow-scripts"
              loading="lazy"
              style={{ height: Math.min(height, MAX_HEIGHT) }}
            />
          )}
        </div>
        <TopicsTable
          topics={published}
          sliders={sliders}
          onSet={(topic) => {
            setChanged(true);
            send({ type: 'set', topic });
          }}
          onRemove={(key) => {
            setChanged(true);
            send({ type: 'remove', key });
          }}
        />
      </div>
    </div>
  );
}

/** A text box with the same colors as the site's code blocks. */
function CodeEditor({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  const theme = usePrismTheme();
  return (
    <div className={styles.editor} style={theme.plain as CSSProperties}>
      <Editor
        value={code}
        onValueChange={onChange}
        padding={16}
        textareaClassName={styles.textarea}
        // Escape, then Tab, moves on to the next control. Without Escape, Tab indents.
        aria-label="The example's code. Press Escape before Tab to leave it."
        highlight={(text) => (
          <Highlight code={text} language="tsx" theme={theme}>
            {({ tokens, getTokenProps }) => (
              <>
                {tokens.map((line, i) => (
                  <span key={i}>
                    {line.map((token, j) => (
                      <span key={j} {...getTokenProps({ token })} />
                    ))}
                    {i < tokens.length - 1 && '\n'}
                  </span>
                ))}
              </>
            )}
          </Highlight>
        )}
      />
    </div>
  );
}
