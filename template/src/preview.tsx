// The FWC editor's "Preview" button shows one component on its own, with props you
// set in the editor. This file's default export wraps that component, so it looks like
// it does in the app. The editor connects it to the robot picked in its Topics tab, so
// there is no title bar here. The app itself doesn't use this file.
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import GlobalStyles from '@mui/material/GlobalStyles';
import { ThemeProvider } from '@mui/material/styles';
import { fwcThemeVariables, theme } from './theme';

export default function PreviewWrapper({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalStyles styles={{ ':root': fwcThemeVariables }} />
      <Box sx={{ p: 2 }}>{children}</Box>
    </ThemeProvider>
  );
}
