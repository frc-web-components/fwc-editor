import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fwcEditor } from 'fwc-editor/vite';

export default defineConfig({
  plugins: [react(), fwcEditor()],
  server: { host: true },
});
