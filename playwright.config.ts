import { defineConfig } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// make-wav.ts (run by `npm run e2e`) writes the fixture before Playwright loads this file.
const fixtures = resolve('test-results/fixtures');
let id = 'missing';
try {
  id = JSON.parse(readFileSync(`${fixtures}/song.json`, 'utf8')).id;
} catch {
  // first load before make-wav: the launch arg points at a missing file
}

const MIC = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/artifacts',
  // Each worker launches its own browser, so each gets its own fake microphone. E2E_WORKERS=1 to serialise.
  workers: Number(process.env.E2E_WORKERS ?? 4),
  timeout: 120_000,
  reporter: [['list']],
  use: {
    // A failed test keeps its trace (page snapshots, console, network); CI uploads test-results/artifacts.
    trace: 'retain-on-failure',
    baseURL: `http://localhost:${PORT}`,
    permissions: ['microphone'],
  },
  // Chromium's fake microphone is fixed per browser launch, so the sharp recording is its own project.
  projects: [
    {
      name: 'clean',
      testIgnore: /tone-sharp\.spec\.ts|goal-ladder\.spec\.ts|drill-song\.spec\.ts|instrument-(tenor|alto)\.spec\.ts|practice-wait\.spec\.ts|drums\.spec\.ts|piano\.spec\.ts|progression(-ear)?\.spec\.ts/,
      // together.spec.ts: the @together, @team and @duet tests need their own microphone; the others run here.
      grepInvert: /@together|@team|@duet|@harmony/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}.wav`] } },
    },
    {
      name: 'silent',
      testMatch: /practice-wait\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-silent.wav`] } },
    },
    {
      name: 'sharp',
      testMatch: /tone-sharp\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-sharp.wav`] } },
    },
    {
      name: 'goal',
      testMatch: /goal-ladder\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-goal.wav`] } },
    },
    {
      name: 'drill',
      testMatch: /drill-song\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-drill.wav`] } },
    },
    {
      name: 'drums',
      testMatch: /drums\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-drums.wav`] } },
    },
    {
      name: 'path',
      testMatch: /progression\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-path.wav`] } },
    },
    {
      name: 'ear',
      testMatch: /progression-ear\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-ear.wav`] } },
    },
    {
      name: 'together',
      testMatch: /together\.spec\.ts/,
      grep: /@together/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-turns.wav`] } },
    },
    {
      name: 'team',
      testMatch: /together\.spec\.ts/,
      grep: /@team/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-team.wav`] } },
    },
    {
      name: 'duet',
      testMatch: /together\.spec\.ts/,
      grep: /@duet/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-duet.wav`] } },
    },
    {
      name: 'harmony',
      testMatch: /harmony\.spec\.ts/,
      grep: /@harmony/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-harmony.wav`] } },
    },
    {
      name: 'tenor',
      testMatch: /instrument-tenor\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-tenor.wav`] } },
    },
    {
      name: 'piano',
      testMatch: /piano\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-piano.wav`] } },
    },
    {
      name: 'alto',
      testMatch: /instrument-alto\.spec\.ts/,
      use: { launchOptions: { args: [...MIC, `--use-file-for-fake-audio-capture=${fixtures}/${id}-alto.wav`] } },
    },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
