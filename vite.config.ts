import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs, so the build works at a domain root or under /dead-ground/ on GitHub Pages.
  base: './',
  build: {
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // Libraries change rarely, so browsers can cache them separately from game code.
        codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] },
      },
    },
  },
});
