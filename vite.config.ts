import { defineConfig } from 'vite';

export default defineConfig({
  base: './',           // relative paths so the bundle works on FB Instant Games or any CDN
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        // Single JS file — FB Instant Games requires everything in one bundle
        manualChunks: undefined,
      },
    },
  },
});
