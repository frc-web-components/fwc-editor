import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

/**
 * A device's fields as a table. Fields the robot program reads ('>' and '<>')
 * can be changed: switches for true/false, text boxes for numbers. The robot
 * program's own outputs ('<') are shown only.
 */
export function DeviceFields({
  fields,
  onChange,
}: {
  fields: Record<string, unknown>;
  onChange: (field: string, value: unknown) => void;
}) {
  // '<init' only says the robot program created the device, which it has if it's listed.
  const names = Object.keys(fields)
    .filter((name) => name !== '<init')
    .sort((a, b) => label(a).localeCompare(label(b)));
  if (names.length === 0) {
    return (
      <Typography variant="body2" color="textSecondary">
        No values yet.
      </Typography>
    );
  }
  return (
    <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td': { py: 0.25, pr: 1, fontSize: 14 } }}>
      <tbody>
        {names.map((name) => {
          const value = fields[name];
          const writable = name.startsWith('>') || name.startsWith('<>');
          return (
            <tr key={name}>
              <Box component="td" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }} title={name}>
                {label(name)}
              </Box>
              <td>
                {writable && typeof value === 'boolean' ? (
                  <Switch size="small" checked={value} onChange={(e) => onChange(name, e.target.checked)} />
                ) : writable && typeof value === 'number' ? (
                  <NumberField value={value} onCommit={(v) => onChange(name, v)} />
                ) : (
                  <span>{format(value)}</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </Box>
  );
}

/** A field's name without its direction prefix, with spaces for underscores. */
function label(name: string): string {
  return name.replace(/^(<>|<|>)/, '').replace(/_/g, ' ');
}

function format(value: unknown): string {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(3);
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

/** A number box that sends its value on Enter or when it loses focus. */
export function NumberField({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  // Follow the robot's value, except while it's being typed over.
  useEffect(() => {
    if (!editing) setDraft(format(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const n = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(n)) onCommit(n);
    else setDraft(format(value));
  };

  return (
    <TextField
      size="small"
      variant="standard"
      value={draft}
      onFocus={() => setEditing(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      slotProps={{ htmlInput: { inputMode: 'decimal', style: { width: 90 } } }}
    />
  );
}
