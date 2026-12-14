import { useEffect, useRef, useState } from 'react';
import { DEFAULT_TEMPLATE, templates } from '../template';
import { workspace } from '../workspace';
import { host } from '../host';
import { folderName } from '../lib/projects';
import { prefs } from '../lib/storage';
import { Store, useStore } from '../lib/store';

const dialogState = new Store<{ open: boolean }>({ open: false });

/** Opens the New project dialog. */
export const openNewProject = () => dialogState.set({ open: true });

/** The path of `name` in the folder `parent`, with the folder's separator. */
const inFolder = (parent: string, name: string) => parent.replace(/[\\/]+$/, '') + (parent.includes('\\') ? '\\' : '/') + name;

/**
 * Asks for a new project's name and the template to start it from, and, for a project
 * on disk, the folder to make it in. Rendered once, in App.
 */
export function NewProjectDialog() {
  const open = useStore(dialogState, (s) => s.open);
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('My App');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [parent, setParent] = useState<string>();
  const store = host().projects;
  const onDisk = store.kind === 'disk';
  const onClose = () => dialogState.set({ open: false });

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setName('My App');
      setTemplate(DEFAULT_TEMPLATE);
      d.showModal();
      // The folder the last project was made in, or the store's home folder.
      if (onDisk) {
        const last = prefs.get<string | null>('projectParent', null);
        if (last) setParent(last);
        else void store.home?.().then(setParent);
      }
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, onDisk, store]);

  const chooseParent = async () => {
    const folder = await store.pickParent?.();
    if (!folder) return;
    setParent(folder);
    prefs.set('projectParent', folder);
  };

  const create = () => {
    if (!name.trim() || (onDisk && !parent)) return;
    onClose();
    void workspace.newProject(name.trim(), template, parent);
  };

  return (
    <dialog ref={dialog} className="new-project" onClose={onClose} aria-labelledby="new-project-title">
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <h2 id="new-project-title">New project</h2>
        <label className="new-project-name">
          Name
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </label>
        {onDisk && (
          <div className="new-project-location">
            <span>Location</span>
            <span className="new-project-path" title={parent}>
              {parent ? inFolder(parent, folderName(name.trim())) : '…'}
            </span>
            <button type="button" onClick={() => void chooseParent()}>
              Change…
            </button>
          </div>
        )}
        <fieldset className="template-list">
          <legend>Start from</legend>
          {templates.map((t) => (
            <label key={t.id} className={template === t.id ? 'template-card selected' : 'template-card'}>
              <input type="radio" name="template" value={t.id} checked={template === t.id} onChange={() => setTemplate(t.id)} />
              <span className="template-title">{t.title}</span>
              {t.description && <span className="template-description">{t.description}</span>}
            </label>
          ))}
        </fieldset>
        <div className="dialog-buttons">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!name.trim() || (onDisk && !parent)}>
            Create
          </button>
        </div>
      </form>
    </dialog>
  );
}
