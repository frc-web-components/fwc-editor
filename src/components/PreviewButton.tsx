import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../lib/store';
import { workspace } from '../workspace';
import { componentLabel } from '../preview/components';

interface Props {
  path: string;
  className?: string;
  title?: string;
  children: ReactNode;
}

/**
 * Previews a component in `path`: the only one at once, or the one picked from a
 * list when the file has several.
 */
export function PreviewButton({ path, className, title, children }: Props) {
  const [menuAt, setMenuAt] = useState<HTMLElement>();
  const close = useCallback(() => setMenuAt(undefined), []);
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const found = workspace.componentsIn(path);
    if (found.length === 1) void workspace.previewComponent({ path, name: found[0].name });
    else setMenuAt(menuAt ? undefined : e.currentTarget);
  };
  return (
    <>
      <button className={className} title={title} onClick={click} aria-haspopup="menu" aria-expanded={!!menuAt}>
        {children}
      </button>
      {menuAt && createPortal(<ComponentMenu path={path} anchor={menuAt} onClose={close} />, document.body)}
    </>
  );
}

function ComponentMenu({ path, anchor, onClose }: { path: string; anchor: HTMLElement; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null);
  const current = useStore(workspace.store, (s) => s.componentPreview);
  const found = workspace.componentsIn(path);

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
    menu.current?.querySelector('button')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  // Below the button, kept inside the window. Measured once: a file tree button hides when the mouse leaves its row.
  const [at] = useState(() => anchor.getBoundingClientRect());
  const width = 260;
  const left = Math.max(4, Math.min(at.left, window.innerWidth - width - 4));
  return (
    // Clicks stop here, so they don't also reach the file tree row the button is in.
    <div
      ref={menu}
      className="menu"
      role="menu"
      style={{ top: at.bottom + 2, left, width }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="menu-title">Preview a component in {path.split('/').pop()}</div>
      {found.length === 0 && <div className="menu-empty">No components found. A component is a function whose name starts with a capital letter.</div>}
      {found.map((c) => {
        const on = current?.path === path && current.name === c.name;
        return (
          <button
            key={c.name}
            role="menuitem"
            className={on ? 'active' : ''}
            onClick={() => {
              onClose();
              void workspace.previewComponent({ path, name: c.name });
            }}
          >
            <span className="menu-check">{on ? '✓' : ''}</span>
            <span className="menu-label">{componentLabel(path, c.name)}</span>
            <span className="menu-note">{c.exportName === 'default' ? 'default export' : c.exportName ? '' : 'not exported'}</span>
          </button>
        );
      })}
    </div>
  );
}
