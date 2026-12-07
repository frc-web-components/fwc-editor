import Typography from '@mui/material/Typography';
import { Panel } from './Panel';

interface NumberCardProps {
  /** Shown above the number. */
  title: string;
  /** The number to show, such as a sensor reading. */
  value: number;
  /** Written after the number, such as "V" or "°". */
  unit?: string;
  /** How many digits to show after the decimal point. */
  decimals?: number;
  /** The number's color. */
  color?: 'normal' | 'good' | 'warning' | 'bad';
}

// Typography's palette colors. (Since MUI 9 it ignores paths such as "success.main".)
const COLORS = { normal: 'textPrimary', good: 'success', warning: 'warning', bad: 'error' } as const;

/**
 * A big number with a title. To try it in the FWC editor, open this file and press
 * "Preview NumberCard" above the preview. Then set its props, or connect them to
 * NetworkTables topics, and save the result as a new component.
 */
export default function NumberCard({ title, value, unit = '', decimals = 1, color = 'normal' }: NumberCardProps) {
  const digits = Math.min(Math.max(Math.round(decimals), 0), 10);

  return (
    <Panel title={title}>
      <Typography variant="h3" component="p" color={COLORS[color]} sx={{ fontVariantNumeric: 'tabular-nums' }}>
        {Number(value).toFixed(digits)}
        {unit && (
          <Typography component="span" variant="h5" color="textSecondary" sx={{ ml: 0.5 }}>
            {unit}
          </Typography>
        )}
      </Typography>
    </Panel>
  );
}
