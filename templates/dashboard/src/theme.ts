import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#4fc3f7' },
    background: { default: '#0f1216', paper: '#171b21' },
  },
  shape: { borderRadius: 10 },
});

export const allianceColors = { red: '#e53935', blue: '#1e88e5', unknown: '#78909c' } as const;

// The @frc-web-components/react components draw their text and lines in the page's text color. These
// CSS variables match the rest of their colors, which default to a light page, to the
// dark theme.
const { text, primary, action } = theme.palette;
export const fwcThemeVariables = {
  '--frc-gyro-dial-color': primary.main,
  '--frc-bar-color': text.primary,
  '--frc-bar-background': action.selected,
  '--frc-bar-foreground': primary.dark,
};
