// Scripted takes for the polyphonic spike: score, band schedule, chirps and playback render.
// Pure: no DOM. All times are seconds relative to the START of the first chirp.
import type { Song } from '../song/types';
import { linearChirp } from './dsp';

export type Part = 'soprano' | 'alto';
export type TakeKind = 'S1' | 'S2-10' | 'S2-3' | 'S2-0' | 'S2x' | 'S3' | 'D1' | 'D2' | 'W-solo' | 'W-band' | 'W-duet';

/** One scored note. midi = sounding note the game expects. play = sounding note the player is told to play. */
export type ScoreNote = { part: Part; midi: number; play: number; t: number; dur: number; label?: string };
export type BandPartial = { freq: number; amp: number };
export type BandLayer = 'bass' | 'chords' | 'counter' | 'double' | 'tick';
export type Envelope = 'pad' | 'pluck' | 'tick';
/** A band sound. partials[0] is the fundamental. amp is the steady digital amplitude before the speaker. */
export type BandEvent = { layer: BandLayer; t: number; dur: number; env: Envelope; partials: BandPartial[] };
export type Chirp = { f0: number; f1: number; dur: number; amp: number; endT: number };

export type TakePlan = {
  version: 1;
  take: TakeKind;
  label: string;
  songId: string | null;
  songTitle: string | null;
  bpm: number;
  tempoFactor: number;
  countInBeats: number;
  /** Time of score beat 0, relative to the first chirp. */
  songStartT: number;
  aec: boolean;
  bandLevelDb: number | null;
  harmonizerRules: boolean | null;
  chirp: Chirp;
  notes: ScoreNote[];
  band: BandEvent[];
  /** Seconds of playback from the first chirp to the end of the buffer. */
  durationS: number;
};

/** What the page writes next to the WAV. */
export type Sidecar = TakePlan & {
  sampleRate: number;
  /** Recording sample at which the first chirp was scheduled to leave the speaker (no latency). */
  expectedChirpSample: number | null;
  ua: string;
  recordedAt: string;
  outputLatencyS?: number;
  baseLatencyS?: number;
};

export const TAKES: { kind: TakeKind; label: string; song: boolean }[] = [
  { kind: 'S1', label: 'S1 · Soprano alone', song: true },
  { kind: 'S2-10', label: 'S2 · Soprano + band, band −10 dB', song: true },
  { kind: 'S2-3', label: 'S2 · Soprano + band, band −3 dB', song: true },
  { kind: 'S2-0', label: 'S2 · Soprano + band, band 0 dB', song: true },
  { kind: 'S2x', label: 'S2x · Band −3 dB, harmonizer rules OFF', song: true },
  { kind: 'S3', label: 'S3 · Band −3 dB, browser echo cancellation ON', song: true },
  { kind: 'D1', label: 'D1 · Soprano + alto, interval set', song: false },
  { kind: 'D2', label: 'D2 · Interval set, one player far away', song: false },
  { kind: 'W-solo', label: 'W · Wrong notes, soprano alone', song: true },
  { kind: 'W-band', label: 'W · Wrong notes, soprano + band −3 dB', song: true },
  { kind: 'W-duet', label: 'W · Wrong notes, soprano + alto', song: false },
];

export const BUFFER_LEAD_S = 0.3;
const CHIRP: Omit<Chirp, 'endT'> = { f0: 500, f1: 5000, dur: 1.0, amp: 0.3 };
const GAP_AFTER_CHIRP_S = 0.7;
const TAIL_BEFORE_END_CHIRP_S = 1.0;
const TAIL_S = 1.0;
const DUET_BPM = 80;
const TICK_HZ = 4000;
const TICK_AMP = 0.06;
/** Band reference amplitude at 0 dB (bass fundamental). */
const BAND_REF_AMP = 0.25;

export const midiToHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const mod = (n: number, m: number) => ((n % m) + m) % m;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (m: number) => `${NAMES[mod(m, 12)]}${Math.floor(m / 12) - 1}`;
/** Written note shown to the player: soprano reads an octave below sounding, alto reads as sounding. */
export const writtenMidi = (part: Part, sounding: number) => (part === 'soprano' ? sounding - 12 : sounding);

// ---------- Harmonizer (ported from the band spike) ----------

const CHORDS = [
  { name: 'I', off: 0, tones: [0, 4, 7] },
  { name: 'V', off: 7, tones: [0, 4, 7] },
  { name: 'IV', off: 5, tones: [0, 4, 7] },
  { name: 'vi', off: 9, tones: [0, 3, 7] },
  { name: 'ii', off: 2, tones: [0, 3, 7] },
];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

type Bar = { startBeat: number; endBeat: number; name: string; pcs: number[]; root: number };

function inRange(pc: number, lo: number, hi: number): number {
  for (let m = lo; m <= hi; m++) if (mod(m, 12) === pc) return m;
  return lo + mod(pc - lo, 12);
}

/** One chord per bar from I, V, IV, vi, ii, chosen by melody-note overlap (downbeat weighted 1.5). */
export function harmonize(song: Song): { keyPc: number; bars: Bar[] } {
  const bpb = song.timeSig[0];
  const keyPc = mod(song.keySig * 7, 12);
  const first = song.notes[0]!.midi;
  const last = song.notes[song.notes.length - 1]!.midi;
  const minor = mod(first, 12) === mod(keyPc + 9, 12) && mod(last, 12) === mod(keyPc + 9, 12);
  const order = minor ? [3, 0, 1, 2, 4].map((i) => CHORDS[i]!) : CHORDS;
  const pickup = song.pickupBeats;
  const end = song.notes.reduce((e, n) => Math.max(e, n.beat + n.beats), 0);
  const nBars = Math.ceil((end - pickup) / bpb - 1e-9);
  const bars: Bar[] = [];
  for (let b = -1; b < nBars; b++) {
    const s = Math.max(0, pickup + b * bpb);
    const e = pickup + (b + 1) * bpb;
    if (e <= s) continue;
    let best: Bar | null = null;
    let bestW = -1;
    for (const ch of order) {
      const pcs = ch.tones.map((t) => mod(keyPc + ch.off + t, 12));
      let w = 0;
      for (const n of song.notes) {
        const ov = Math.min(e, n.beat + n.beats) - Math.max(s, n.beat);
        if (ov > 0 && pcs.includes(mod(n.midi, 12))) w += ov * (Math.abs(n.beat - s) < 1e-6 ? 1.5 : 1);
      }
      if (w > bestW + 1e-9) {
        bestW = w;
        best = { startBeat: s, endBeat: Math.min(e, end), name: ch.name, pcs, root: mod(keyPc + ch.off, 12) };
      }
    }
    bars.push(best!);
  }
  return { keyPc, bars };
}

function partials(f0: number, harm: number[], amp: number, cutAbove500: boolean): BandPartial[] {
  return harm.map((h, k) => {
    const freq = f0 * (k + 1);
    return { freq, amp: amp * h * (cutAbove500 && freq > 500 ? 0.1 : 1) };
  });
}

/**
 * Band events for a song. rules = the research's harmonizer rules:
 * bass and chords below 500 Hz with partials above 500 Hz cut 20 dB, counter-melody a third or
 * sixth below and 10 dB under the bass in a plucked (non-recorder) timbre, and no band partial within
 * ±100 cents of an expected player f0. rules = false doubles the melody in unison and an octave below.
 */
export function bandEvents(song: Song, notes: ScoreNote[], songStartT: number, spb: number, levelDb: number, rules: boolean, countInBeats: number): BandEvent[] {
  const L = BAND_REF_AMP * 10 ** (levelDb / 20);
  const harm = harmonize(song);
  const scale = new Set(MAJOR.map((s) => mod(harm.keyPc + s, 12)));
  const ev: BandEvent[] = [];
  const bpb = song.timeSig[0];
  const at = (beat: number) => songStartT + beat * spb;
  const BASS_H = [1, 0.5, 0.3, 0.2, 0.12, 0.08];
  const chordRange: [number, number] = rules ? [48, 59] : [72, 83];
  const bars = harm.bars.map((b) => ({ ...b }));
  // Count-in bar: the first chord, so the verifier can measure the band level with nobody playing.
  const firstBar = bars[0]!;
  bars.unshift({ ...firstBar, startBeat: -countInBeats, endBeat: -0.15 });
  for (const bar of bars) {
    const len = bar.endBeat - bar.startBeat;
    const bassMidi = inRange(bar.root, 40, 51);
    ev.push({ layer: 'bass', t: at(bar.startBeat), dur: Math.min(len, 2) * spb * 0.95, env: 'pad', partials: partials(midiToHz(bassMidi), BASS_H, L, rules) });
    if (bpb === 4 && len > 2) {
      const fifth = inRange(mod(bar.root + 7, 12), 40, 51);
      ev.push({ layer: 'bass', t: at(bar.startBeat + 2), dur: (len - 2) * spb * 0.95, env: 'pad', partials: partials(midiToHz(fifth), BASS_H, L, rules) });
    }
    for (const pc of bar.pcs) {
      const m = inRange(pc, chordRange[0], chordRange[1]);
      ev.push({ layer: 'chords', t: at(bar.startBeat), dur: len * spb * 0.97, env: 'pad', partials: partials(midiToHz(m), rules ? [1, 0.4, 0.2, 0.1] : [1, 0.5, 0.3], L * 0.4, rules) });
    }
  }
  const pickup = song.pickupBeats;
  for (const n of song.notes) {
    const bi = Math.max(0, Math.min(harm.bars.length - 1, Math.floor((n.beat - pickup) / bpb) + (pickup > 0 ? 1 : 0)));
    const pcs = harm.bars[bi]!.pcs;
    const snd = n.midi + 12;
    if (!rules) {
      ev.push({ layer: 'double', t: at(n.beat), dur: n.beats * spb * 0.95, env: 'pad', partials: partials(midiToHz(snd), [1, 0.25, 0.08], L * 0.5, false) });
      ev.push({ layer: 'double', t: at(n.beat), dur: n.beats * spb * 0.95, env: 'pad', partials: partials(midiToHz(snd - 12), [1, 0.25, 0.08], L * 0.3, false) });
    }
    if (n.beats < 1) continue;
    let pick: number | null = null;
    for (const iv of [4, 3, 9, 8]) if (pcs.includes(mod(snd - iv, 12)) && scale.has(mod(snd - iv, 12))) { pick = iv; break; }
    if (pick == null) for (const iv of [3, 4, 8, 9]) if (scale.has(mod(snd - iv, 12))) { pick = iv; break; }
    let cm = snd - (pick ?? 4) - (rules ? 24 : 12);
    while (rules && midiToHz(cm) >= 500) cm -= 12;
    const counterAmp = rules ? L * 10 ** (-10 / 20) : L * 0.6;
    ev.push({ layer: 'counter', t: at(n.beat), dur: n.beats * spb * 0.95, env: rules ? 'pluck' : 'pad', partials: partials(midiToHz(cm), rules ? [1, 0.15] : [1, 0.25, 0.08], counterAmp, rules) });
  }
  if (rules) {
    // Rule: no band partial within ±100 cents of any expected f0 sounding at the same time (±50 ms).
    for (const e of ev) {
      for (const p of e.partials) {
        for (const nt of notes) {
          if (Math.min(nt.t + nt.dur, e.t + e.dur) - Math.max(nt.t, e.t) <= -0.05) continue;
          if (Math.abs(1200 * Math.log2(p.freq / midiToHz(nt.midi))) < 100) p.amp = 0;
        }
      }
    }
  }
  return ev;
}

function ticks(fromT: number, beats: number, spb: number): BandEvent[] {
  const out: BandEvent[] = [];
  for (let b = 0; b < beats; b++) out.push({ layer: 'tick', t: fromT + b * spb, dur: 0.03, env: 'tick', partials: [{ freq: TICK_HZ, amp: TICK_AMP }] });
  return out;
}

// ---------- Duet scripts (sounding MIDI) ----------

type Pair = [alto: number, soprano: number, label: string];
const D1_PAIRS: Pair[] = [
  [72, 76, 'M3'], [74, 77, 'm3'], [72, 77, 'P4'], [72, 79, 'P5'], [67, 76, 'M6'],
  [76, 76, 'unison'], [76, 77, 'm2'], [74, 76, 'M2'], [67, 79, 'octave'], [65, 84, 'twelfth'],
  [79, 74, 'crossing'], [77, 72, 'crossed P4'],
];
const D1_RUN: Pair[] = [
  [65, 76, 'run'], [67, 77, 'run'], [69, 79, 'run'], [71, 81, 'run'],
  [72, 84, 'run octave'], [74, 83, 'run'], [76, 81, 'run'], [77, 79, 'run'],
];
const WD_PAIRS: Pair[] = [
  [72, 76, 'M3'], [74, 77, 'm3'], [72, 77, 'P4'], [72, 79, 'P5'], [67, 76, 'M6'],
  [69, 76, 'P5'], [71, 79, 'm6'], [74, 81, 'P5'], [65, 76, 'M7'], [67, 74, 'P5'],
];

function duetNotes(pairs: [Pair, number][], spb: number, start: number): ScoreNote[] {
  const out: ScoreNote[] = [];
  let beat = 0;
  for (const [[a, s, label], beats] of pairs) {
    const t = start + beat * spb;
    out.push({ part: 'soprano', midi: s, play: s, t, dur: beats * spb * 0.92, label });
    out.push({ part: 'alto', midi: a, play: a, t, dur: beats * spb * 0.92, label });
    beat += beats;
  }
  return out;
}

const WRONG_STEPS = [1, -2, -1, 2];

/** Picks a wrong note 1 or 2 semitones away that stays in range and avoids the partner's pitch. */
function wrongOf(midi: number, k: number, lo: number, avoid: number[] = []): number {
  for (let j = 0; j < 4; j++) {
    const step = WRONG_STEPS[(k + j) % 4]!;
    const w = midi + step;
    if (w >= lo && !avoid.includes(w)) return w;
  }
  return midi + 1;
}

// ---------- Plan ----------

export type BuildOpts = { song?: Song; tempoFactor?: number };

export function buildTake(kind: TakeKind, opts: BuildOpts): TakePlan {
  const meta = TAKES.find((t) => t.kind === kind)!;
  const tempoFactor = opts.tempoFactor ?? 1;
  const duet = kind === 'D1' || kind === 'D2' || kind === 'W-duet';
  const song = duet ? null : opts.song;
  if (!duet && !song) throw new Error(`take ${kind} needs a song`);
  const bpm = (song ? song.bpm : DUET_BPM) * tempoFactor;
  const spb = 60 / bpm;
  const bpb = song ? song.timeSig[0] : 4;
  const countInBeats = bpb >= 3 ? bpb : bpb * 2;
  const pickup = song ? song.pickupBeats : 0;
  // Score beat 0 is the pickup's start. The count-in ends where the pickup starts.
  const songStartT = CHIRP.dur + GAP_AFTER_CHIRP_S + countInBeats * spb;

  let notes: ScoreNote[];
  if (song) {
    notes = song.notes.map((n) => ({ part: 'soprano' as const, midi: n.midi + 12, play: n.midi + 12, t: songStartT + n.beat * spb, dur: n.beats * spb }));
    if (kind === 'W-solo' || kind === 'W-band') {
      let k = 0;
      notes.forEach((n, i) => {
        if (k < 10 && i % 3 === 2 && n.dur >= spb * 0.99) n.play = wrongOf(n.midi, k++, 72);
      });
    }
  } else if (kind === 'W-duet') {
    notes = duetNotes([...WD_PAIRS, ...WD_PAIRS].map((p) => [p, 2] as [Pair, number]), spb, songStartT);
    let ks = 0;
    let ka = 0;
    for (let i = 0; i < notes.length; i += 2) {
      const s = notes[i]!;
      const a = notes[i + 1]!;
      if ((i / 2) % 2 === 0) s.play = wrongOf(s.midi, ks++, 72, [a.midi, a.midi + 12]);
      else a.play = wrongOf(a.midi, ka++, 65, [s.midi, s.midi - 12]);
    }
  } else {
    notes = duetNotes([...D1_PAIRS.map((p) => [p, 2] as [Pair, number]), ...D1_RUN.map((p) => [p, 1] as [Pair, number])], spb, songStartT);
  }

  const songEnd = notes.reduce((e, n) => Math.max(e, n.t + n.dur), songStartT);
  const endT = songEnd + TAIL_BEFORE_END_CHIRP_S;
  const scoreBeats = Math.ceil((songEnd - songStartT) / spb - 1e-6);
  const countStart = songStartT + (pickup % 1) * spb - countInBeats * spb;
  // Pickup: count-in ticks continue straight into the song's beat grid.
  let band = ticks(countStart, countInBeats, spb).concat(ticks(songStartT + (pickup % 1) * spb, scoreBeats, spb));

  const levels: Partial<Record<TakeKind, number>> = { 'S2-10': -10, 'S2-3': -3, 'S2-0': 0, S2x: -3, S3: -3, 'W-band': -3 };
  const bandLevelDb = levels[kind] ?? null;
  const rules = bandLevelDb === null ? null : kind !== 'S2x';
  if (song && bandLevelDb !== null) band = band.concat(bandEvents(song, notes, songStartT, spb, bandLevelDb, rules!, countInBeats));

  return {
    version: 1,
    take: kind,
    label: meta.label,
    songId: song ? song.id : null,
    songTitle: song ? song.title : null,
    bpm,
    tempoFactor,
    countInBeats,
    songStartT,
    aec: kind === 'S3',
    bandLevelDb,
    harmonizerRules: rules,
    chirp: { ...CHIRP, endT },
    notes,
    band,
    durationS: endT + CHIRP.dur + TAIL_S,
  };
}

// ---------- Rendering ----------

function envAt(env: Envelope, x: number, dur: number): number {
  if (env === 'tick') return Math.min(1, x / 0.001) * Math.exp(-x / 0.008);
  const a = env === 'pluck' ? 0.005 : 0.02;
  const r = 0.04;
  let g = Math.min(1, x / a, (dur - x) / r);
  if (env === 'pluck') g *= Math.exp(-x / 0.4);
  return Math.max(0, g);
}

/** Adds one band event to buf, whose sample 0 is plan time `t0`. */
export function addEvent(buf: Float32Array, sr: number, t0: number, e: BandEvent, gain = 1): void {
  const s0 = Math.max(0, Math.round((e.t - t0) * sr));
  const s1 = Math.min(buf.length, Math.round((e.t - t0 + e.dur) * sr));
  const ps = e.partials.filter((p) => p.amp > 0 && p.freq < sr / 2);
  for (let i = s0; i < s1; i++) {
    const x = i / sr - (e.t - t0);
    const g = envAt(e.env, x, e.dur) * gain;
    if (g === 0) continue;
    let v = 0;
    for (const p of ps) v += p.amp * Math.sin(2 * Math.PI * p.freq * x);
    buf[i] = buf[i]! + g * v;
  }
}

export function chirpSignal(c: Chirp, sr: number): Float32Array {
  return linearChirp(c.f0, c.f1, c.dur, c.amp, sr);
}

/** The whole playback (chirp, count-in, band, ticks, end chirp). Sample 0 is BUFFER_LEAD_S before the first chirp. */
export function renderPlayback(plan: TakePlan, sr: number): Float32Array {
  const buf = new Float32Array(Math.ceil((BUFFER_LEAD_S + plan.durationS) * sr));
  const ch = chirpSignal(plan.chirp, sr);
  const t0 = -BUFFER_LEAD_S;
  buf.set(ch, Math.round(BUFFER_LEAD_S * sr));
  buf.set(ch, Math.round((BUFFER_LEAD_S + plan.chirp.endT) * sr));
  for (const e of plan.band) addEvent(buf, sr, t0, e);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.max(-1, Math.min(1, buf[i]!));
  return buf;
}
