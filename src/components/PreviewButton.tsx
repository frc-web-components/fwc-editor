import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../lib/store';
import { workspace } from '../workspace';
import { componentLabel, isPackagePath } from '../preview/components';

interface Props {
  /** A project file, or a package such as '@mui/material'. */
  path: string;
  className?: string;
  title?: string;
  disabled?: boolean;
  children: ReactNode;
}

/**
 * Previews a component in `path`: the only one at once, or the one picked from a
 * list when the file has several. A package's components are always listed.
 */
export function PreviewButton({ path, className, title, disabled, children }: Props) {
  const [menuAt, setMenuAt] = useState<HTMLElement>();
  const close = useCallback(() => setMenuAt(undefined), []);
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isPackagePath(path)) void workspace.loadPackageComponents(path);
    const found = workspace.componentsIn(path);
    if (found.length === 1 && !isPackagePath(path)) void workspace.previewComponent({ path, name: found[0].name });
    else setMenuAt(menuAt ? undefined : e.currentTarget);
  };
  return (
    <>
      <button className={className} title={title} disabled={disabled} onClick={click} aria-haspopup="menu" aria-expanded={!!menuAt}>
        {children}
      </button>
      {menuAt && createPortal(<ComponentMenu path={path} anchor={menuAt} onClose={close} />, document.body)}
    </>
  );
}

// Lists longer than this get a filter box.
const FILTER_FROM = 10;

function ComponentMenu({ path, anchor, onClose }: { path: string; anchor: HTMLElement; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null);
  const current = useStore(workspace.store, (s) => s.componentPreview);
  const lookup = useStore(workspace.store, (s) => (isPackagePath(path) ? s.packageComponents[path] : undefined));
  const [filter, setFilter] = useState('');
  const found = workspace.componentsIn(path);
  const q = filter.trim().toLowerCase();
  const shown = q ? found.filter((c) => componentLabel(path, c.name).toLowerCase().includes(q)) : found;
  const pkg = isPackagePath(path);
  const loading = pkg && !lookup?.names && !lookup?.error;

  const pick = (name: string) => {
    onClose();
    void workspace.previewComponent({ path, name });
  };

  useEffect(() => {
    const onDown = (e: Event) => {
      // Not on the button: its click closes the menu itself.
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !anchor.contains(t)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  // The filter box when there is one, else the first item, once the list is there.
  const filtered = found.length > FILTER_FROM;
  useEffect(() => {
    if (!loading) menu.current?.querySelector<HTMLElement>(filtered ? 'input' : 'button')?.focus();
  }, [loading, filtered]);

  // Below the button, kept inside the window. Measured once: a file tree button hides when the mouse leaves its row.
  const [at] = useState(() => anchor.getBoundingClientRect());
  const width = 260;
  const left = Math.max(4, Math.min(at.left, window.innerWidth - width - 4));
  const top = at.bottom + 2;
  return (
    // Clicks stop here, so they don't also reach the file tree row the button is in.
    <div
      ref={menu}
      className="menu"
      role="menu"
      style={{ top, left, width, maxHeight: Math.max(160, window.innerHeight - top - 8) }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="menu-title">{pkg ? `Preview a component from ${path}` : `Preview a component in ${path.split('/').pop()}`}</div>
      {filtered && (
        <input
          className="search menu-filter"
          placeholder={`Filter ${found.length} components`}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && shown.length) pick(shown[0].name);
            if (e.key === 'ArrowDown') menu.current?.querySelector<HTMLElement>('.menu-items button')?.focus();
          }}
        />
      )}
      {loading && <div className="menu-empty">Looking for components in {path}…</div>}
      {lookup?.error && <div className="menu-empty">{lookup.error}</div>}
      {!pkg && found.length === 0 && <div className="menu-empty">No components found. A component is a function whose name starts with a capital letter.</div>}
      {filtered && q && shown.length === 0 && <div className="menu-empty">No component matches “{filter.trim()}”.</div>}
      <div className="menu-items">
        {shown.map((c) => {
          const on = current?.path === path && current.name === c.name;
          return (
            <button key={c.name} role="menuitem" className={on ? 'active' : ''} onClick={() => pick(c.name)}>
              <span className="menu-check">{on ? '✓' : ''}</span>
              <span className="menu-label">{componentLabel(path, c.name)}</span>
              <span className="menu-note">{c.exportName === 'default' || c.name === 'default' ? 'default export' : c.exportName ? '' : 'not exported'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
