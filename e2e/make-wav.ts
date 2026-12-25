import { mkdirSync, writeFileSync } from 'node:fs';
import { LIBRARY } from '../src/library/songs';
import { renderPerformance, mixParts, TIMBRES, LEAD_S } from '../tests/helpers/virtualPlayer';
import { harmonyParts } from '../src/duet/harmony';
import { MELODY_LEAD_S } from '../src/harmony/melodyVoice';
import { playerSong, turnsPlan } from '../src/game/turns';
import { drill } from './drill-fixture';
import { INSTRUMENTS, fitOctaves, fitSong } from '../src/song/instruments';
import { writeMidi } from '../tests/helpers/writeMidi';
import { writeMusicXml } from '../tests/helpers/writeMusicXml';
import { drumHits, mixHits, renderVoices, type Tier } from '../src/audio/drums';
import { DRUM_GAIN } from '../src/audio/drumConfig';
import { Combo } from '../src/game/grading';
import { barLength } from '../src/song/constants';
import { exerciseById } from '../src/progress/stations';
import { ECHO_RUNGS } from '../src/progress/echo';
import { noteName } from '../src/game/tunerModel';
import { TUNE_KEYS } from '../src/piano/tune';
import { renderPiano } from '../tests/helpers/piano';

const RATE = 48000;
/** Drum level in the drums fixture, in dB against the recorder's sustained RMS (accent peak over 10 ms windows). */
export const DRUM_MIX_DB = -10;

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
// Play along at 100 % expects the first note 4 beats after the click; the performance has its first note at LEAD_S.
const padS = (4 * 60) / testSong.bpm - LEAD_S;
const padded = new Int16Array(Math.round(padS * RATE) + pcm.length);
padded.set(pcm, Math.round(padS * RATE));
// Play together (projects 'together' and 'team'), at tempo 100 %. Take turns: two sopranos with different timbres, each
// playing their own phrases, summed on one signal. Team: two sopranos 10 cents apart, both with 20 ms jitter.
// Both are padded so beat 0 lands LEAD_BEATS - firstBeat beats after Start, as the together screen schedules it.
{
  const padFor = (firstBeat: number): number => Math.max(0, Math.round(((4 - firstBeat) * 60 / testSong.bpm - LEAD_S) * RATE));
  const padWith = (buf: Float32Array, firstBeat: number): Int16Array => {
    const pad = padFor(firstBeat);
    const out = new Int16Array(pad + buf.length);
    out.set(pcm16(buf), pad);
    return out;
  };
  const plan = turnsPlan(testSong, 2, 1);
  const turnsMix = mixParts([0, 1].map((p) => renderPerformance(playerSong(plan, p, INSTRUMENTS.soprano).song, {
    sampleRate: RATE, harmonics: TIMBRES[p === 0 ? 'sopranoA' : 'sopranoB'], seed: 11 + p,
  })));
  writeFileSync(`test-results/fixtures/${testSong.id}-turns.wav`, wav(padWith(turnsMix, plan.song.notes[0]?.beat ?? 0)));
  const teamMix = mixParts([0, 10].map((cents, p) => renderPerformance(testSong, {
    sampleRate: RATE, centsOffset: cents, jitterMs: 20, harmonics: TIMBRES[p === 0 ? 'sopranoA' : 'sopranoB'], seed: 21 + p,
  })));
  writeFileSync(`test-results/fixtures/${testSong.id}-team.wav`, wav(padWith(teamMix, testSong.notes[0]?.beat ?? 0)));
  // Duet (project 'duet'): two parts from harmonyParts, soprano and alto, the alto 6 dB down, both at tempo 100 %.
  // The app makes the parts for the players' instruments: both e2e players are soprano (the default).
  const duetParts = harmonyParts(testSong, 2, [INSTRUMENTS.soprano, INSTRUMENTS.soprano]);
  const duetSeats = [{ inst: 'soprano', timbre: 'sopranoA', db: 0 }, { inst: 'alto', timbre: 'alto', db: -6 }] as const;
  const duetMix = mixParts(duetSeats.map((x, p) => {
    const a = renderPerformance(fitOctaves(duetParts[p]!, INSTRUMENTS[x.inst]).song, {
      sampleRate: RATE, instrument: x.inst, harmonics: TIMBRES[x.timbre], jitterMs: 20, centsOffset: p * 6 - 3, seed: 31 + p,
    });
    return a.map((v) => v * 10 ** (x.db / 20));
  }));
  writeFileSync(`test-results/fixtures/${testSong.id}-duet.wav`, wav(padWith(duetMix, testSong.notes[0]?.beat ?? 0)));
  // Second harmony (project 'harmony'): part 2 alone, no melody (the app's melody comes from the page). The page starts the
  // melody MELODY_LEAD_S after the first frame, so beat 0 sits that much later than in the together screen.
  const harmonyPart = fitOctaves(harmonyParts(testSong, 2)[1]!, INSTRUMENTS.soprano).song;
  const harmonyPcm = padWith(renderPerformance(harmonyPart, { sampleRate: RATE, jitterMs: 20, seed: 41 }), harmonyPart.notes[0]?.beat ?? 0);
  const harmonyLead = new Int16Array(Math.round(MELODY_LEAD_S * RATE) + harmonyPcm.length);
  harmonyLead.set(harmonyPcm, Math.round(MELODY_LEAD_S * RATE));
  writeFileSync(`test-results/fixtures/${testSong.id}-harmony.wav`, wav(harmonyLead));
}
// A piano 43 cents flat (the parent's): the four setup keys, then the song (project 'piano'). Every page starts the file from
// its beginning, so a run hears the four keys first. Practice waits through them.
{
  const keys = renderPiano({ ...testSong, bpm: 60, notes: TUNE_KEYS.map((midi, i) => ({ midi, beat: i * 1.6, beats: 1.4 })) }, { sampleRate: RATE, cents: -43 }).audio;
  const melody = renderPiano(testSong, { sampleRate: RATE, cents: -43, tempo: 0.85, seed: 2 }).audio;
  const all = new Float32Array(keys.length + melody.length);
  all.set(keys);
  all.set(melody, keys.length);
  writeFileSync(`test-results/fixtures/${testSong.id}-piano.wav`, wav(pcm16(all)));
}
// Ten seconds of silence: Practice has nothing to match, so it shows its waiting hint.
writeFileSync(`test-results/fixtures/${testSong.id}-silent.wav`, wav(new Int16Array(RATE * 10)));
writeFileSync(`test-results/fixtures/${testSong.id}-goal.wav`, wav(padded));
// The padded performance plus the field drums at DRUM_MIX_DB, for the 'drums' project (Play along with Fife & drum).
{
  const tiers = (bar: number): Tier => {
    const sorted = [...testSong.notes].sort((a, b) => a.beat - b.beat);
    const barStart = testSong.pickupBeats + bar * barLength(testSong.timeSig);
    const combo = new Combo();
    for (const n of sorted) if (n.beat < barStart - 1e-9) combo.hit('perfect');
    return combo.multiplier;
  };
  const rms = (buf: ArrayLike<number>, w: number, start: number) => {
    let sum = 0;
    for (let j = 0; j < w; j++) sum += (buf[start + j] ?? 0) ** 2;
    return Math.sqrt(sum / w);
  };
  const w = Math.round(RATE * 0.01);
  const clean = Float32Array.from(padded, (v) => v / 32767);
  const levels: number[] = [];
  for (let i = 0; i + w <= clean.length; i += w) levels.push(rms(clean, w, i));
  const top = Math.max(...levels);
  const on = levels.filter((x) => x >= top / 2);
  const sustained = on.reduce((a, b) => a + b, 0) / on.length;
  const voices = renderVoices(RATE);
  const probe = mixHits([{ t: 0.01, voice: 'accent', gain: DRUM_GAIN.accent }], voices, RATE, Math.round(RATE * 0.3));
  let accentPeak = 0;
  for (let i = 0; i + w <= probe.length; i += w >> 1) accentPeak = Math.max(accentPeak, rms(probe, w, i));
  const scale = (sustained * 10 ** (DRUM_MIX_DB / 20)) / accentPeak;
  const songStart = padS + LEAD_S;
  const hits = drumHits(testSong, 1, tiers).map((h) => ({ ...h, t: h.t + songStart, gain: h.gain * scale }));
  const drums = mixHits(hits, voices, RATE, clean.length);
  writeFileSync(`test-results/fixtures/${testSong.id}-drums.wav`, wav(Int16Array.from(clean, (v, i) => Math.round(Math.max(-1, Math.min(1, v + drums[i]!)) * 32767))));
}
// Progression: the first exercise of station 1, played as written (the 'path' project), and the echo item of rung 0 with seed 1
// (the 'ear' project; the spec pins Date.now to 1 so the screen draws seed 1). The echo WAV opens with silence: the synth plays
// the item first and the screen ignores the microphone until 0.4 s after it.
{
  const ex = exerciseById('ex-1-1');
  if (!ex) throw new Error('exercise ex-1-1 is missing');
  writeFileSync(`test-results/fixtures/${testSong.id}-path.wav`, wav(pcm16(renderPerformance(ex, { sampleRate: RATE }))));
  const echo = pcm16(renderPerformance(ECHO_RUNGS[0]!.make(1), { sampleRate: RATE }));
  const silence = new Int16Array(Math.round(RATE * 6.5));
  const withLead = new Int16Array(silence.length + echo.length);
  withLead.set(echo, silence.length);
  writeFileSync(`test-results/fixtures/${testSong.id}-ear.wav`, wav(withLead));
}
writeFileSync(`test-results/fixtures/${testSong.id}-drill.wav`, wav(both));
// The pinned song as score files, for the import e2e (lattice-exact, so the note count is the song's).
writeFileSync('test-results/fixtures/song.mid', writeMidi(testSong));
writeFileSync('test-results/fixtures/song.musicxml', writeMusicXml(testSong));
writeFileSync('test-results/fixtures/song.json', JSON.stringify({ id: testSong.id, title: testSong.title, seconds, notes: testSong.notes.length, firstNote: noteName(testSong.notes[0]!.midi) }));
console.log(`wrote ${testSong.id}.wav, ${seconds.toFixed(1)} s`);
