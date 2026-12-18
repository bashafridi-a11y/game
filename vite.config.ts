import { defineConfig } from 'vite';

// Tauri expects a fixed dev port and relative asset paths in the bundle.
// three.js and its post-processing add-ons go into their own chunks: they change
// far less often than the game code, so a new build keeps them cached. three.js
// core is one ~600 kB module that cannot be split further, hence the 650 kB limit.
export default defineConfig({
  base: './',
  server: { port: 1420, strictPort: true },
  build: {
    target: 'es2022',
    outDir: 'dist',
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three-addons', test: /node_modules[\\/]three[\\/]examples[\\/]/, priority: 2 },
            { name: 'three-core', test: /node_modules[\\/]three[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
});
