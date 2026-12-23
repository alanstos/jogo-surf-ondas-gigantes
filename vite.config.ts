import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Caminhos relativos: funciona em qualquer subpasta do GitHub Pages.
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/*.test.ts'] },
});
