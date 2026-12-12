/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { pwa } from './pwa.vite.ts';

// A relative base ('./') makes every emitted asset URL relative to index.html, so the
// same build works at the domain root, under a GitHub Pages repository subpath
// (https://user.github.io/bookscape-3d/) or from any other static host. Routing is
// hash-based, so no server rewrites are needed. BASE_PATH can force an absolute base.
const base = process.env.BASE_PATH ?? './';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), pwa()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    css: false,
  },
});
