import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#4fc3f7' },
    background: { default: '#0f1216', paper: '#171b21' },
  },
  shape: { borderRadius: 10 },
});

export const allianceColors = { red: '#e53935', blue: '#1e88e5' } as const;

// The FRC web components draw in their shadow DOM and default to dark text for a
// light page. These CSS variables match them to the dark theme.
const text = theme.palette.text.primary;
export const fwcThemeVariables = {
  '--frc-gyro-color': text,
  '--frc-gyro-dial-color': theme.palette.primary.main,
  '--frc-bar-color': text,
  '--frc-bar-background': theme.palette.action.selected,
  '--frc-voltage-view-foreground-color': '#ffbd2f',
  '--frc-sendable-chooser-label-color': text,
  '--frc-network-alerts-header-color': theme.palette.action.selected,
  '--frc-network-alerts-text-color': text,
  '--frc-label-text-color': text,
  '--frc-axis-text-color': text,
};
