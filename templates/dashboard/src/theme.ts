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

// The @frc-web-components/react components draw their text and lines in the page's text color. These
// CSS variables match the rest of their colors, which default to a light page, to the
// dark theme.
const { text, primary, secondary, action, divider } = theme.palette;
export const fwcThemeVariables = {
  '--frc-gyro-dial-color': primary.main,
  '--frc-bar-color': text.primary,
  '--frc-bar-background': action.selected,
  '--frc-bar-foreground': primary.dark,
  '--frc-voltage-view-foreground-color': '#ffbd2f',
  '--frc-network-alerts-header-color': action.selected,
  '--frc-network-alerts-text-color': text.primary,
  '--frc-preferences-header-background-color': action.selected,
  '--frc-preferences-label-color': text.primary,
  '--frc-button-background-color': action.selected,
  '--frc-button-text-color': text.primary,
  '--frc-button-toggled-background-color': primary.main,
  '--frc-button-toggled-text-color': primary.contrastText,
  '--frc-toggle-switch-color': action.disabled,
  '--frc-gauge-color': action.selected,
  '--frc-gauge-fill-color': primary.main,
  '--frc-gauge-text-color': text.primary,
  '--frc-encoder-value-color': text.secondary,
  '--frc-robot-subsystem-header-color': secondary.main,
  '--frc-line-chart-grid-color': divider,
};
