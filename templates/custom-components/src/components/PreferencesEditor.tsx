import { useState } from 'react';
import { usePreferences } from '@frc-web-components/react';
import { NumberInput } from './NumberInput';

/** Every value WPILib's Preferences class saves on the robot, with a box to change each. */
export function PreferencesEditor() {
  // preferences is an object such as { "Arm/Raised Angle": 90, "Slow Mode": false }.
  const { preferences, setPreference } = usePreferences();
  const [search, setSearch] = useState('');

  const shown = Object.entries(preferences).filter(([name]) => name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <input
        placeholder="Search"
        aria-label="Search preferences"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ width: '100%', boxSizing: 'border-box', padding: 4, marginBottom: 8 }}
      />
      {shown.map(([name, value]) => (
        <label key={name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          {name}
          {/* A preference is a number, a boolean or text, and each needs its own kind of box. */}
          {typeof value === 'number' ? (
            <NumberInput label={name} value={value} onChange={(number) => setPreference(name, number)} />
          ) : typeof value === 'boolean' ? (
            <input type="checkbox" checked={value} onChange={(e) => setPreference(name, e.target.checked)} />
          ) : (
            <input value={value} onChange={(e) => setPreference(name, e.target.value)} style={{ width: 90, padding: 4 }} />
          )}
        </label>
      ))}
      {shown.length === 0 && <p>No preferences</p>}
    </div>
  );
}
