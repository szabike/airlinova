import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  optimizeDeps: {
    // MapLibre GL v6 spawns a sibling module worker (maplibre-gl-worker.mjs)
    // that Vite's pre-bundler must not relocate into .vite/deps.
    exclude: ['maplibre-gl'],
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          maplibre: ['maplibre-gl'],
          motion: ['motion'],
        },
      },
    },
  },
});
