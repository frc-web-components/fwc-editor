import { CommitInput } from './CommitInput.js';
import { cx, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-preferences {
  display: inline-block;
  width: 250px;
  height: 250px;
  font-family: sans-serif;
}
.fwc-preferences-container {
  display: flex;
  flex-direction: column;
  gap: 3px;
  height: 100%;
  width: 100%;
}
.fwc-preferences header {
  background: var(--frc-preferences-header-background-color, lightblue);
  color: var(--frc-preferences-label-color, black);
  text-align: center;
  padding: 5px 3px;
  border-radius: 3px;
  margin: 0 3px;
  font-size: 15px;
}
.fwc-preferences-search {
  padding: 0 3px;
}
.fwc-preferences-scroll {
  flex: 1;
  overflow: auto;
  width: 100%;
  box-sizing: border-box;
}
.fwc-preferences-grid {
  padding: 3px;
  display: inline-grid;
  grid-template-columns: repeat(2, 1fr);
  column-gap: 8px;
  row-gap: 5px;
  align-items: center;
  justify-items: start;
  box-sizing: border-box;
}
.fwc-preferences input::placeholder {
  color: var(--frc-preferences-placeholder-text-color, #888);
}
.fwc-preferences input {
  margin: 0;
  box-sizing: border-box;
  color: var(--frc-preferences-input-text-color, currentColor);
  background: var(--frc-preferences-input-background-color, rgba(127, 127, 127, 0.2));
}
.fwc-preferences input:not([type='checkbox']) {
  width: 100%;
  border: none;
  outline: none;
  padding: 2px 4px;
  border-radius: 2px;
}
.fwc-preferences input[type='checkbox'] {
  width: 20px;
  height: 20px;
  appearance: none;
  -webkit-appearance: none;
  display: flex;
  align-content: center;
  justify-content: center;
  font-size: 2rem;
  padding: 0.1rem;
  border-radius: 3px;
}
.fwc-preferences input[type='checkbox']::before {
  content: ' ';
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' height='24' viewBox='0 -960 960 960' width='24' style='&%2310; fill: white;&%2310;'%3E%3Cpath d='M382-218 130-470l75-75 177 177 375-375 75 75-450 450Z'/%3E%3C/svg%3E");
  background-size: 100% 100%;
  width: 100%;
  height: 100%;
  transform-origin: bottom left;
  transform: scale(0);
}
.fwc-preferences input[type='checkbox']:checked::before {
  transform: scale(1);
}
.fwc-preferences input[type='checkbox']:checked {
  background: #0c6ce9;
}
.fwc-preferences input::-webkit-outer-spin-button,
.fwc-preferences input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.fwc-preferences input[type='number'] {
  -moz-appearance: textfield;
}
.fwc-preferences-number {
  display: flex;
  background: var(--frc-preferences-input-background-color, rgba(127, 127, 127, 0.2));
  box-sizing: border-box;
  height: 20px;
  border-radius: 2px;
}
.fwc-preferences-number button {
  padding: 0;
  height: 100%;
  width: 20px;
  border: none;
  cursor: pointer;
  background: none;
  line-height: 20px;
  font-size: 15px;
  color: var(--frc-preferences-input-button-text-color, currentColor);
}
.fwc-preferences .fwc-preferences-number input {
  flex: 1;
  background: none;
  text-align: center;
  min-width: 0;
}
.fwc-preferences label {
  color: var(--frc-preferences-label-color, currentColor);
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  width: 100%;
}
`;

/** Preference values by name. A nested record is a subtable, shown with its path in front of each name. */
export type PreferenceValues = {
  [name: string]: PreferenceValues | string | number | boolean;
};

function withValue(prefs: PreferenceValues, path: string[], value: string | number | boolean): PreferenceValues {
  const [first, ...rest] = path;
  if (rest.length === 0) return { ...prefs, [first]: value };
  const child = prefs[first];
  return { ...prefs, [first]: withValue(typeof child === 'object' ? child : {}, rest, value) };
}

export interface PreferencesProps extends StyleProps {
  /** The preferences to edit, such as the values in WPILib's Preferences table. */
  preferences?: PreferenceValues;
  /** Show only the preferences whose path contains this text. */
  search?: string;
  /** Hide the "Preferences" header. */
  hideTitle?: boolean;
  /** Called with a preference's path, such as "Arm/kP", and its new value when it's edited. */
  onChange?: (path: string, value: string | number | boolean) => void;
  /** Called with the search text as it's typed. */
  onSearch?: (search: string) => void;
}

/** A searchable list of preferences with an input for each. Names starting with "." are hidden. */
export function Preferences({ preferences = {}, search = '', hideTitle = false, onChange, onSearch, className, style }: PreferencesProps) {
  useStyles('preferences', css);
  const [prefs, setPrefs] = useSyncedState(preferences, JSON.stringify(preferences));
  const [query, setQuery] = useSyncedState(search);

  const update = (path: string[], value: string | number | boolean) => {
    setPrefs(withValue(prefs, path, value));
    onChange?.(path.join('/'), value);
  };

  const renderInputs = (values: PreferenceValues, parents: string[]): JSX.Element[] =>
    Object.entries(values)
      .filter(([name, value]) => {
        if (name.startsWith('.')) return false;
        if (!query || typeof value === 'object') return true;
        return [...parents, name].join('/').toLowerCase().includes(query.toLowerCase());
      })
      .flatMap(([name, value]) => {
        const path = [...parents, name];
        const source = path.join('/');
        const label = (
          <label key={`${source}-label`} title={source}>
            {source}
          </label>
        );
        if (typeof value === 'boolean') {
          return [
            label,
            <input key={source} type="checkbox" aria-label={source} checked={value} onChange={(ev) => update(path, ev.target.checked)} />,
          ];
        }
        if (typeof value === 'number') {
          return [
            label,
            <div key={source} className="fwc-preferences-number">
              <button type="button" aria-label={`Decrease ${source}`} onClick={() => update(path, value - 1)}>
                -
              </button>
              <CommitInput type="number" aria-label={source} value={value} onCommit={(text) => update(path, parseFloat(text))} />
              <button type="button" aria-label={`Increase ${source}`} onClick={() => update(path, value + 1)}>
                +
              </button>
            </div>,
          ];
        }
        if (typeof value === 'string') {
          return [label, <CommitInput key={source} type="text" aria-label={source} value={value} onCommit={(text) => update(path, text)} />];
        }
        return renderInputs(value, path);
      });

  return (
    <div className={cx('fwc-preferences', className)} style={style}>
      <div className="fwc-preferences-container">
        {!hideTitle && <header>Preferences</header>}
        <div className="fwc-preferences-search">
          <input
            placeholder="Search..."
            aria-label="Search preferences"
            value={query}
            onChange={(ev) => {
              setQuery(ev.target.value);
              onSearch?.(ev.target.value);
            }}
          />
        </div>
        <div className="fwc-preferences-scroll">
          <div className="fwc-preferences-grid">{renderInputs(prefs, [])}</div>
        </div>
      </div>
    </div>
  );
}

export default Preferences;
