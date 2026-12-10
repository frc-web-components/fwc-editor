import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // One copy of React, however the path to this project is spelled. On Windows a
  // linked package can reach node_modules as c:\ while the app reaches it as C:\,
  // and the bundle then gets two Reacts and crashes on load.
  resolve: { dedupe: ['react', 'react-dom'] },
});
