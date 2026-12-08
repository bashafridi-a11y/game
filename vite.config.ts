import { defineConfig } from 'vite';

// Tauri expects a fixed dev port and relative asset paths in the bundle.
export default defineConfig({
  base: './',
  server: { port: 1420, strictPort: true },
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1200 }, // three.js and its post-processing add ~700 kB
});
