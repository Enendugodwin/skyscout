import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the built app works at a GitHub Pages project path (/skyscout/).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1500,
  },
});
