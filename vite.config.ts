import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',   // absolute paths for custom domain deployment
  server: {
    port: 5173,
    hmr: false,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Split Phaser into its own chunk so the browser can cache it separately
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
    // Increase warning threshold — Phaser is large by design
    chunkSizeWarningLimit: 3000,
  },
});
