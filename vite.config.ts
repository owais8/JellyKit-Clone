import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // "/" locally. The GitHub Pages workflow sets BASE_PATH to "/<repo>/".
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  // One PDF engine: the maintained fork is a drop-in replacement that also supports encryption.
  resolve: { alias: { 'pdf-lib': '@cantoo/pdf-lib' } },
  server: { port: 5173, strictPort: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
