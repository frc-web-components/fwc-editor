import { useSyncedState } from './util.js';
import type { InputHTMLAttributes } from 'react';

interface CommitInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  type: 'text' | 'number';
  value: string | number;
  /** Called with the text when it's committed: on Enter, or when the input loses focus after an edit. */
  onCommit: (text: string) => void;
}

/**
 * An input that reports its value like the native change event: once the edit is
 * done rather than on every keystroke. It shows `value` again whenever that changes.
 */
export function CommitInput({ type, value, onCommit, onBlur, onKeyDown, ...rest }: CommitInputProps) {
  const [draft, setDraft] = useSyncedState(String(value));
  const commit = () => {
    if (draft !== String(value)) onCommit(draft);
  };
  return (
    <input
      {...rest}
      type={type}
      value={draft}
      onChange={(ev) => setDraft(ev.target.value)}
      onBlur={(ev) => {
        commit();
        onBlur?.(ev);
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter') commit();
        onKeyDown?.(ev);
      }}
    />
  );
}
