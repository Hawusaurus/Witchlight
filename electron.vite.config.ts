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
      rollupOptions: { input: 'index.html' },
    },
  },
});
