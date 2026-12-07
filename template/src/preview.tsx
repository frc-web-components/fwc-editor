// The FWC editor's "Preview" button shows one component on its own, with props you
// set in the editor. This file's default export wraps that component, so it looks
// and connects like it does in the app: the same theme, and the title bar that picks
// the simulator or the robot. The app itself doesn't use this file.
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import GlobalStyles from '@mui/material/GlobalStyles';
import { ThemeProvider } from '@mui/material/styles';
import { ConnectionBar } from './dashboard/ConnectionBar';
import { useRobotConnection } from './dashboard/useRobotConnection';
import { fwcThemeVariables, theme } from './theme';

export default function PreviewWrapper({ children }: { children: ReactNode }) {
  useRobotConnection();

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalStyles styles={{ ':root': fwcThemeVariables }} />
      <ConnectionBar />
      <Box sx={{ p: 2 }}>{children}</Box>
    </ThemeProvider>
  );
}
