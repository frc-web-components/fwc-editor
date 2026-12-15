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
