import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#4fc3f7' },
    background: { default: '#0f1216', paper: '#171b21' },
  },
  shape: { borderRadius: 10 },
});

// The @frc-web-components/react components draw their text and lines in the page's text color. These
// CSS variables match the rest of their colors, which default to a light page, to the
// dark theme. Add more from the component docs as you use more components.
const { text, primary, divider } = theme.palette;
export const fwcThemeVariables = {
  '--frc-bar-background': divider,
  '--frc-bar-color': text.primary,
  '--frc-bar-foreground': primary.dark,
};
