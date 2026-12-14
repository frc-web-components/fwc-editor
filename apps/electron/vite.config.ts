import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fwcEditor } from 'fwc-editor/vite';

// The page. The main process and the preload script are built by scripts/build-electron.mjs.
export default defineConfig({
  plugins: [react(), fwcEditor()],
});
