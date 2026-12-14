// The Material UI theme for the editor's own MUI parts (the title bar, its menus and
// the start page), in the colors of styles.css. The rest of the editor is plain CSS.
import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#3794ff', dark: '#0e639c', contrastText: '#fff' },
    background: { default: '#1e1e1e', paper: '#252526' },
    text: { primary: '#cccccc', secondary: '#8b8b8b' },
    divider: '#3c3c3c',
    error: { main: '#f48771' },
  },
  typography: {
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontSize: 13,
    button: { textTransform: 'none' },
  },
  shape: { borderRadius: 4 },
  components: {
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none', border: '1px solid #3c3c3c' } } },
    MuiMenuItem: { styleOverrides: { root: { minHeight: 28, fontSize: 13, paddingTop: 3, paddingBottom: 3 } } },
    MuiTooltip: { defaultProps: { disableInteractive: true } },
  },
});
