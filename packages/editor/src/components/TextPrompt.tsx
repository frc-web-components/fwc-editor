import { useEffect, useRef, useState } from 'react';
import { Store, useStore } from '../lib/store';

// A stand-in for window.prompt(), which Electron doesn't support.

interface Request {
  message: string;
  value: string;
  resolve: (value: string | null) => void;
}

const requests = new Store<{ current?: Request }>({});

/** Asks for a line of text. Resolves to null when the user cancels. */
export function askText(message: string, value = ''): Promise<string | null> {
  requests.get().current?.resolve(null);
  return new Promise((resolve) => requests.set({ current: { message, value, resolve } }));
}

/** Shows the question askText asked. Rendered once, in App. */
export function TextPromptDialog() {
  const request = useStore(requests, (s) => s.current);
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState('');

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (request) {
      setValue(request.value);
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [request]);

  const finish = (result: string | null) => {
    if (!request) return;
    requests.set({ current: undefined });
    request.resolve(result);
  };

  return (
    <dialog ref={dialog} className="text-prompt" onClose={() => finish(null)}>
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          finish(value);
        }}
      >
        <label>
          {request?.message}
          <input type="text" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </label>
        <div className="dialog-buttons">
          <button type="button" onClick={() => finish(null)}>
            Cancel
          </button>
          <button type="submit" className="primary">
            OK
          </button>
        </div>
      </form>
    </dialog>
  );
}
