import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        'pitch-test': 'pitch-test.html',
        'poly-test': 'poly-test.html',
        'scan-timing': 'scan-timing.html',
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
