import { mkdirSync, writeFileSync } from 'node:fs';
import { LIBRARY } from '../src/library/songs';

const RATE = 48000;
const LEAD_S = 1.5;
const TAIL_S = 2.5;
const AMP = 0.3;
// The analyser window is 2048 samples (43 ms), so a 25 ms dip smears to about -3 dB and the 6 dB
// rule never sees it. 60 ms fills the window.
const DIP_S = 0.06;
const HARMONICS = [1, 0.3, 0.15];

export const testSong = LIBRARY.reduce((a, b) => (b.notes.length < a.notes.length ? b : a));

export function render(): { pcm: Int16Array; seconds: number } {
  const song = testSong;
  const spb = 60 / song.bpm;
  const last = song.notes[song.notes.length - 1]!;
  const songS = (last.beat + last.beats) * spb;
  const total = Math.ceil((LEAD_S + songS + TAIL_S) * RATE);
  const buf = new Float32Array(total);
  const sorted = [...song.notes].sort((a, b) => a.beat - b.beat);
  sorted.forEach((n, i) => {
    const next = sorted[i + 1];
    const start = Math.round((LEAD_S + n.beat * spb) * RATE);
    const end = Math.round((LEAD_S + (n.beat + n.beats) * spb) * RATE);
    const f = 440 * 2 ** ((n.midi + 12 - 69) / 12);
    const sameNext = next !== undefined && next.midi === n.midi && next.beat <= n.beat + n.beats + 1e-6;
    const adjacent = next !== undefined && next.beat <= n.beat + n.beats + 1e-6;
    const dipN = Math.round(DIP_S * RATE);
    const gapN = Math.round(0.015 * RATE);
    const ramp = Math.round(0.003 * RATE);
    for (let k = start; k < end && k < total; k++) {
      const t = (k - start) / RATE;
      let a = 0;
      HARMONICS.forEach((h, j) => (a += h * Math.sin(2 * Math.PI * f * (j + 1) * t)));
      let env = Math.min(1, (k - start) / ramp, (end - k) / ramp);
      if (sameNext && k >= end - dipN) env *= 10 ** (-10 / 20);
      else if (adjacent && !sameNext && k >= end - gapN) env = 0;
      buf[k] = (AMP / 1.45) * a * env;
    }
  });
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
writeFileSync('test-results/fixtures/song.json', JSON.stringify({ id: testSong.id, title: testSong.title, seconds }));
console.log(`wrote ${testSong.id}.wav, ${seconds.toFixed(1)} s`);
