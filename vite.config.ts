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
        'name-that-tune': 'name-that-tune.html',
        'scan-timing': 'scan-timing.html',
        'piano-test': 'piano-test.html',
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // The closed-loop tests (tests/loop/) render and analyse whole songs. On CI's 4-core runner some took over
    // vitest's 5 s default and kept the gate red from 2026-12-01 (together.loop 'team 6 players', follow.loop).
    testTimeout: 30_000,
  },
});
