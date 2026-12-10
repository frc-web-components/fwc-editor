import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#4fc3f7' },
    background: { default: '#0f1216', paper: '#171b21' },
  },
  shape: { borderRadius: 10 },
});

/** The colors the planner draws with on the field. */
export const plannerColors = {
  start: '#1e88e5',
  waypoint: '#ffa726',
  selected: theme.palette.primary.main,
  path: '#ffa726',
  robot: '#e0e0e0',
  trail: '#80deea',
} as const;

// The @frc-web-components/react components draw their text and lines in the page's text color. These
// CSS variables match the rest of their colors, which default to a light page, to the
// dark theme. Add more from the component docs as you use more components.
const { text, primary, action } = theme.palette;
export const fwcThemeVariables = {
  '--frc-button-background-color': action.selected,
  '--frc-button-text-color': text.primary,
  '--frc-button-toggled-background-color': primary.main,
  '--frc-button-toggled-text-color': primary.contrastText,
};
