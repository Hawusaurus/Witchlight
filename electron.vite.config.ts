import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    build: {
      rollupOptions: { input: { index: 'src/desktop/main.ts' } },
    },
  },
  renderer: {
    root: '.',
    build: {
      minify: true,
      // The game reads the pixels of its sprites. Chromium forbids that for pictures in files of their own.
      assetsInlineLimit: (file) => file.endsWith('.png'),
      rollupOptions: { input: 'index.html' },
    },
  },
});
