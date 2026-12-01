import { mkdirSync, writeFileSync } from 'node:fs';
import { LIBRARY } from '../src/library/songs';
import { renderPerformance } from '../tests/helpers/virtualPlayer';
import { drill } from './drill-fixture';
import { INSTRUMENTS, fitSong } from '../src/song/instruments';

const RATE = 48000;

// Pinned by id: new library songs must not change the e2e fixture (it was the shortest song on 2026-12-01).
export const TEST_SONG_ID = 'nu-tandas-tusen-juleljus';
const pinned = LIBRARY.find((s) => s.id === TEST_SONG_ID);
if (!pinned) throw new Error(`e2e test song ${TEST_SONG_ID} is not in the library`);
export const testSong = pinned;

/** Clean virtual performance of testSong: 1.5 s lead, 2.5 s tail, 25 ms -10 dB tongued-repeat dips. */
export function render(centsOffset = 0): { pcm: Int16Array; seconds: number } {
  const buf = renderPerformance(testSong, { sampleRate: RATE, centsOffset });
  const total = buf.length;
  const pcm = new Int16Array(total);
  for (let i = 0; i < total; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, buf[i]!)) * 32767);
  return { pcm, seconds: total / RATE };
}

function wav(pcm: Int16Array): Buffer {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

mkdirSync('test-results/fixtures', { recursive: true });
const { pcm, seconds } = render();
writeFileSync(`test-results/fixtures/${testSong.id}.wav`, wav(pcm));
// The same performance 40 cents sharp, for the "less air" tone tip (its own Playwright project).
writeFileSync(`test-results/fixtures/${testSong.id}-sharp.wav`, wav(render(40).pcm));
// Song performance, then the transition drill's performance: the 'drill' project plays a run, then the drill.
const drillBuf = renderPerformance(drill.song!, { sampleRate: RATE });
const both = new Int16Array(pcm.length + drillBuf.length);
both.set(pcm);
drillBuf.forEach((v, i) => { both[pcm.length + i] = Math.round(Math.max(-1, Math.min(1, v)) * 32767); });
// Tenor and alto sounding pitch. The alto plays the song as the app fits it (a +12 shift for this song).
const pcm16 = (buf: ArrayLike<number>): Int16Array => Int16Array.from(buf, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
writeFileSync(`test-results/fixtures/${testSong.id}-tenor.wav`, wav(pcm16(renderPerformance(testSong, { sampleRate: RATE, instrument: 'tenor' }))));
const altoSong = fitSong(testSong, INSTRUMENTS.alto).song;
writeFileSync(`test-results/fixtures/${testSong.id}-alto.wav`, wav(pcm16(renderPerformance(altoSong, { sampleRate: RATE, instrument: 'alto' }))));
writeFileSync(`test-results/fixtures/${testSong.id}-drill.wav`, wav(both));
writeFileSync('test-results/fixtures/song.json', JSON.stringify({ id: testSong.id, title: testSong.title, seconds }));
console.log(`wrote ${testSong.id}.wav, ${seconds.toFixed(1)} s`);
