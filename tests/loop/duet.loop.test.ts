import { afterAll, describe, expect, it } from 'vitest';
import { DuetJudge, type NoteVerdict, type PartNote } from '../../src/duet/judge';
import { isCollision } from '../../src/duet/collision';
import { DUET_MAX_PARTS, FRAME_N } from '../../src/duet/duetConfig';
import { INSTRUMENTS, type InstrumentId } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { slideBuffers } from '../helpers/offline';
import { mulberry32 } from '../helpers/tone';
import { LEAD_S, mixParts, plannedNotes, renderPerformance, TIMBRES } from '../helpers/virtualPlayer';

// Duet spike: N parts rendered by the virtual player (own recorder and timbre, 20 ms jitter, +-10 cents),
// summed onto one microphone signal and judged by DuetJudge on 4096-sample buffers (hop 800 at 48 kHz).
// Prints one row per (parts, gap, quiet part) and asserts DUET_MAX_PARTS equals what the table earns.
const SR = 48000;
const BPM = 90;
const GAPS = [0, -6, -12, -20];
const BAR_GAPS = [0, -6, -12]; // the spec bar covers gaps down to -12 dB

type Seat = { id: InstrumentId; timbre: keyof typeof TIMBRES };
const SEATS: Record<number, Seat[]> = {
  2: [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'alto', timbre: 'alto' }],
  3: [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'soprano', timbre: 'sopranoB' }, { id: 'alto', timbre: 'alto' }],
  4: [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'soprano', timbre: 'sopranoB' }, { id: 'alto', timbre: 'alto' }, { id: 'tenor', timbre: 'tenor' }],
};

/** Sounding range of a recorder: written range minus the written offset. */
const soundingRange = (id: InstrumentId): [number, number] => {
  const i = INSTRUMENTS[id];
  return [i.range[0] - i.writtenOffset, i.range[1] - i.writtenOffset];
};
const inRange = (id: InstrumentId, m: number): boolean => m >= soundingRange(id)[0] && m <= soundingRange(id)[1];

/** A chord list: chords[c][part] = sounding MIDI. */
type Chords = number[][];

function twoPartMaterial(): Chords {
  const rand = mulberry32(6);
  const out: Chords = [];
  const [sLo, sHi] = soundingRange('soprano');
  for (let iv = 0; iv <= 19; iv++) {
    for (const sign of iv === 0 ? [1] : [1, -1]) {
      for (let k = 0; k < 2; k++) {
        for (let tries = 0; tries < 200; tries++) {
          const a = sLo + Math.floor(rand() * (sHi - sLo + 1));
          const b = a + sign * iv;
          if (inRange('soprano', a) && inRange('alto', b)) {
            out.push([a, b]);
            break;
          }
        }
      }
    }
  }
  // Scripted crossing: the soprano rises while the alto falls through the shared range 72..91.
  for (let k = 0; k <= 8; k++) out.push([75 + k * 2, 91 - k * 2]);
  return out;
}

const TRIADS = [[0, 4, 7], [0, 3, 7], [0, 3, 6], [0, 4, 8]];
const SEVENTHS = [[0, 4, 7, 11], [0, 4, 7, 10], [0, 3, 7, 10], [0, 3, 6, 9]];

function chordMaterial(parts: number): Chords {
  const seats = SEATS[parts]!;
  const rand = mulberry32(60 + parts);
  const out: Chords = [];
  const assign = (pitches: number[]): number[] | null => {
    for (let tries = 0; tries < 400; tries++) {
      const order = pitches.map((_, i) => i).sort(() => rand() - 0.5);
      const voicing = order.map((i) => pitches[i]! + [0, 12, -12][Math.floor(rand() * 3)]!);
      if (voicing.every((m, p) => inRange(seats[p]!.id, m))) return voicing;
    }
    return null;
  };
  const shapes = parts === 3 ? TRIADS : SEVENTHS;
  for (const shape of shapes) {
    for (let inv = 0; inv < shape.length; inv++) {
      const stack = shape.map((x, i) => 72 + x + (i < inv ? 12 : 0));
      const v = assign(stack);
      if (v) out.push(v);
    }
  }
  for (let k = 0; k < 40; k++) {
    const v = seats.map((s) => {
      const [lo, hi] = soundingRange(s.id);
      return lo + Math.floor(rand() * (hi - lo + 1));
    });
    out.push(v);
  }
  return out;
}

const material = (parts: number): Chords => (parts === 2 ? twoPartMaterial() : chordMaterial(parts));

/** Written-pitch song for one part: one note per beat. */
function partSong(chords: Chords, part: number, id: InstrumentId): Song {
  const off = INSTRUMENTS[id].writtenOffset;
  return {
    id: `duet-${part}`, title: 'duet', bpm: BPM, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
    notes: chords.map((c, i) => ({ midi: c[part]! + off, beat: i, beats: 1 })),
  };
}

type PartAudio = { audio: Float32Array; starts: number[] };
function renderPart(chords: Chords, part: number, seat: Seat, wrongAt?: Record<number, number>): PartAudio {
  const song = partSong(chords, part, seat.id);
  const rand = mulberry32(900 + part);
  const opts = { instrument: seat.id, harmonics: TIMBRES[seat.timbre], jitterMs: 20, centsOffset: (rand() * 2 - 1) * 10, seed: 11 + part, wrongAt };
  return { audio: renderPerformance(song, opts), starts: plannedNotes(song, opts).map((n) => n.start - LEAD_S) };
}

const spb = 60 / BPM;
const scoreNotes = (chords: Chords): PartNote[] =>
  chords.flatMap((c, i) => c.map((m, p) => ({ part: p, index: i, sounding: m, t: i * spb, dur: spb })));

const collides = (chords: Chords, p: number, i: number): boolean => chords[i]!.some((m, q) => q !== p && isCollision(chords[i]![p]!, m));

function run(chords: Chords, mix: Float32Array) {
  const judge = new DuetJudge(scoreNotes(chords), SR);
  const verdicts: NoteVerdict[] = [];
  const us: number[] = [];
  for (const { buf, t } of slideBuffers(mix, SR, FRAME_N, 800)) {
    const t0 = performance.now();
    verdicts.push(...judge.push(buf, t - LEAD_S));
    us.push((performance.now() - t0) * 1000);
  }
  return { verdicts, us };
}

const pct = (a: number[], p: number): string => {
  if (a.length === 0) return '-';
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor((s.length * p) / 100))]!.toFixed(0);
};
const scaled = (a: Float32Array, db: number): Float32Array => a.map((v) => v * 10 ** (db / 20));

type Row = { parts: number; gap: number; quiet: number | null; line: string; ok: boolean };
const rows: Row[] = [];

describe('Duet gap table', () => {
  for (const parts of [2, 3, 4]) {
    it(`${parts} parts`, () => {
      const seats = SEATS[parts]!;
      const chords = material(parts);
      const clean = seats.map((s, p) => renderPart(chords, p, s));
      // Wrong pass: 10 scripted wrong notes per part (semitone or whole tone off), at distinct chords.
      const rand = mulberry32(77 + parts);
      const wrongSets = seats.map(() => {
        const w: Record<number, number> = {};
        while (Object.keys(w).length < 10) w[Math.floor(rand() * chords.length)] = [-2, -1, 1, 2][Math.floor(rand() * 4)]!;
        return w;
      });
      // The renderer's `wrongAt` is the MIDI actually played in written pitch.
      const wrong = seats.map((s, p) => {
        const abs: Record<number, number> = {};
        for (const [i, d] of Object.entries(wrongSets[p]!)) abs[Number(i)] = chords[Number(i)]![p]! + INSTRUMENTS[s.id].writtenOffset + d;
        return renderPart(chords, p, s, abs);
      });
      for (const gap of GAPS) {
        for (const quiet of gap === 0 ? [null] : seats.map((_, p) => p)) {
          const gains = seats.map((_, p) => (p === quiet ? gap : 0));
          const mixOf = (src: PartAudio[]) => mixParts(src.map((a, p) => scaled(a.audio, gains[p]!)));
          const { verdicts, us } = run(chords, mixOf(clean));
          const total = chords.length * parts;
          expect(verdicts.length).toBe(total);
          let coll = 0, nonColl = 0, nonCollHit = 0, correctWrong = 0, missed = 0;
          const onsetErr: number[] = [];
          for (const v of verdicts) {
            const c = collides(chords, v.part, v.index);
            if (c) coll++; else { nonColl++; if (v.verdict === 'hit') nonCollHit++; }
            if (v.verdict === 'wrong') correctWrong++;
            if (v.verdict === 'missed') missed++;
            if (!c && v.verdict === 'hit' && v.onsetT !== null) onsetErr.push(Math.abs(v.onsetT - clean[v.part]!.starts[v.index]!) * 1000);
          }
          const wv = run(chords, mixOf(wrong)).verdicts;
          let flagged = 0, scripted = 0;
          for (const v of wv) {
            if (wrongSets[v.part]![v.index] !== undefined) { scripted++; if (v.verdict === 'wrong') flagged++; }
          }
          const hitPct = (100 * nonCollHit) / Math.max(1, nonColl);
          const ok = !BAR_GAPS.includes(gap) || (hitPct >= 95 && correctWrong === 0);
          rows.push({
            parts, gap, quiet, ok,
            line: `${parts}p gap ${String(gap).padStart(3)} quiet ${quiet === null ? '-' : quiet} | notes ${String(total).padStart(3)} coll ${String(coll).padStart(3)} | nonColl hit ${hitPct.toFixed(1).padStart(5)}% | correct->wrong ${correctWrong} | missed ${missed} | wrongFlag ${((100 * flagged) / Math.max(1, scripted)).toFixed(0)}% | onset p50/p95 ${pct(onsetErr, 50)}/${pct(onsetErr, 95)} ms | ${(us.reduce((a, b) => a + b, 0) / us.length).toFixed(0)}/${pct(us, 95)} us/frame${ok ? '' : '  FAIL'}`,
          });
        }
      }
    }, 600_000);
  }

  afterAll(() => {
    console.log(['Duet gap table', ...rows.map((r) => r.line)].join('\n'));
  });

  it('DUET_MAX_PARTS equals the largest part count that meets the bar', () => {
    const passes = (n: number): boolean => rows.filter((r) => r.parts === n).every((r) => r.ok) && rows.some((r) => r.parts === n);
    let max = 0;
    for (const n of [2, 3, 4]) {
      if (!passes(n)) break;
      max = n;
    }
    expect(DUET_MAX_PARTS).toBe(max);
  });
});
