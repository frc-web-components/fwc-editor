import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-key-value-table {
  border-collapse: collapse;
  margin: 25px 0;
  font-size: 0.9em;
  font-family: sans-serif;
  min-width: 400px;
  box-shadow: 0 0 20px rgba(0, 0, 0, 0.15);
  max-width: 100%;
}
.fwc-key-value-table thead tr {
  background-color: #009879;
  color: #ffffff;
  text-align: left;
}
.fwc-key-value-table th {
  text-align: left;
}
.fwc-key-value-table th,
.fwc-key-value-table td {
  padding: 12px 15px;
  max-width: 600px;
}
.fwc-key-value-table td div {
  max-height: 150px;
  overflow-y: auto;
}
.fwc-key-value-table tbody tr {
  border-bottom: 1px solid var(--frc-key-value-table-border-color, rgba(127, 127, 127, 0.3));
}
.fwc-key-value-table tbody tr:nth-of-type(even) {
  background-color: var(--frc-key-value-table-stripe-color, rgba(127, 127, 127, 0.1));
}
`;

export interface KeyValueTableProps extends StyleProps {
  /** The rows: each key with its value as JSON. */
  keyValuePairs?: Record<string, unknown>;
}

/** A table of keys and their values as JSON. */
export function KeyValueTable({ keyValuePairs = {}, className, style }: KeyValueTableProps) {
  useStyles('key-value-table', css);
  return (
    <table className={cx('fwc-key-value-table', className)} style={style}>
      <thead>
        <tr>
          <th>Key</th>
          <th>Value</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(keyValuePairs).map(([key, value]) => (
          <tr key={key}>
            <td>{key}</td>
            <td>
              <div>{JSON.stringify(value, null, 2)}</div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default KeyValueTable;
