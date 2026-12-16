import { Fragment, isValidElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { useColorMode, usePrismTheme } from '@docusaurus/theme-common';
import Editor from 'react-simple-code-editor';
import type { EditorColors, LiveEditor } from '../../../live/editor';
import type { FromSandbox, ToSandbox, Topic } from '../../../live/protocol';
import { highlight } from './highlight';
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

/**
 * Imports a file plugin.ts made. The site's build would look for it among its own modules,
 * so this hides the import from it.
 */
const importFile = new Function('url', 'return import(url)') as (url: string) => Promise<typeof import('../../../live/editor')>;

const CODE_LABEL = "The example's code. Press Escape before Tab to leave it.";
const CODE_PADDING = 16;
/** How tall the code can get before it scrolls. */
const MAX_CODE_HEIGHT = 480;

/**
 * The code, in the same colors as the site's code blocks. It starts as a plain text box.
 * When the reader clicks into it, an editor with completions loads and takes its place.
 */
function CodeEditor({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  const theme = usePrismTheme();
  const dark = useColorMode().colorMode === 'dark';
  const editorUrl = useBaseUrl('/live/editor/index.js');
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<LiveEditor>(undefined);
  const loading = useRef(false);
  const [loaded, setLoaded] = useState(false);

  const colors = useMemo<EditorColors>(() => ({ dark, plain: theme.plain, highlight: (text) => highlight(text, theme) }), [dark, theme]);

  const latest = useRef({ colors, onChange });
  latest.current = { colors, onChange };

  useEffect(() => editor.current?.setCode(code), [code]);
  useEffect(() => editor.current?.setColors(colors), [colors]);
  useEffect(() => () => editor.current?.dispose(), []);

  const load = async (textBox: HTMLTextAreaElement) => {
    // The editor doesn't work well with a touch keyboard.
    if (loading.current || window.matchMedia('(pointer: coarse)').matches) return;
    loading.current = true;
    let createEditor: Awaited<ReturnType<typeof importFile>>['createEditor'];
    try {
      ({ createEditor } = await importFile(editorUrl));
    } catch (error) {
      // The text box still works. Clicking into it again tries again.
      console.warn("Couldn't load the code editor.", error);
      loading.current = false;
      return;
    }
    // The reader left the page meanwhile.
    if (!host.current) return;

    const { fontFamily, fontSize, lineHeight } = getComputedStyle(textBox);
    const options = {
      code: textBox.value,
      selection: document.activeElement === textBox ? ([textBox.selectionStart, textBox.selectionEnd] as const) : undefined,
      colors: latest.current.colors,
      label: CODE_LABEL,
      fontFamily,
      fontSize: parseFloat(fontSize),
      lineHeight: parseFloat(lineHeight),
      padding: CODE_PADDING,
      maxHeight: MAX_CODE_HEIGHT,
      onChange: (newCode: string) => latest.current.onChange(newCode),
    };
    flushSync(() => setLoaded(true));
    editor.current = createEditor(host.current, options);
  };

  return (
    <div className={styles.editor} style={{ ...(theme.plain as CSSProperties), maxHeight: MAX_CODE_HEIGHT }}>
      <div ref={host} />
      {!loaded && (
        <Editor
          value={code}
          onValueChange={onChange}
          onFocus={(e) => void load(e.target as HTMLTextAreaElement)}
          padding={CODE_PADDING}
          textareaClassName={styles.textarea}
          // Escape, then Tab, moves on to the next control. Without Escape, Tab indents.
          aria-label={CODE_LABEL}
          highlight={(text) =>
            colors.highlight(text).map((line, i) => (
              <Fragment key={i}>
                {i > 0 && '\n'}
                {line.map((piece, j) => (
                  <span key={j} style={piece.style}>
                    {piece.text}
                  </span>
                ))}
              </Fragment>
            ))
          }
        />
      )}
    </div>
  );
}
