import { defineConfig } from 'vitest/config';
import { swPlugin } from './build/swPlugin';

export default defineConfig({
  base: './',
  plugins: [swPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        'pitch-test': 'pitch-test.html',
        'poly-test': 'poly-test.html',
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
