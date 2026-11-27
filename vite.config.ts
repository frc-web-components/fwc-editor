import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Everything is bundled locally: the built `dist/` folder must work from any
// static HTTP server, under any sub-path, with no internet access.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 16000,
    // esbuild.wasm and other binaries must stay separate files, never inlined.
    assetsInlineLimit: 0,
  },
  server: { host: true },
});
