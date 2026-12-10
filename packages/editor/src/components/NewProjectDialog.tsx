import { useEffect, useRef, useState } from 'react';
import { DEFAULT_TEMPLATE, templates } from '../template';
import { workspace } from '../workspace';

/** Asks for a new project's name and the template to start it from. */
export function NewProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('My App');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setName('My App');
      setTemplate(DEFAULT_TEMPLATE);
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  const create = () => {
    if (!name.trim()) return;
    onClose();
    void workspace.newProject(name.trim(), template);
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
          <button type="submit" className="primary" disabled={!name.trim()}>
            Create
          </button>
        </div>
      </form>
    </dialog>
  );
}
