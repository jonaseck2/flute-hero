import { describe, expect, it } from 'vitest';
import { analyseFrame, type AnalysedFrame } from '../../src/audio/analyse';
import { yin } from '../../src/audio/yin';
import { freqToWritten, levelDb, SILENCE_DB } from '../../src/audio/pitch';
import type { TrackEvent } from '../../src/audio/tracker';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';
import { tone } from '../helpers/tone';
import { plannedNotes, renderPerformance, type PerformanceOpts, type PlannedNote } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

const RATE = 48000;
const song = (id: string): Song => {
  const s = LIBRARY.find((x) => x.id === id);
  if (!s) throw new Error(`no song ${id}`);
  return s;
};
type Onset = Extract<TrackEvent, { type: 'onset' }>;

function perform(s: Song, opts: PerformanceOpts = {}) {
  const audio = renderPerformance(s, opts);
  const frames = runOffline(audio, RATE);
  const onsets = trackOffline(frames).filter((e): e is Onset => e.type === 'onset');
  return { frames, onsets, plan: plannedNotes(s, opts) };
}

/** Pairs each planned note with the onset nearest its start (within 60 ms) at any pitch. */
function pair(plan: PlannedNote[], onsets: Onset[]): (Onset | undefined)[] {
  return plan.map((p) => {
    let best: Onset | undefined;
    for (const o of onsets) {
      if (Math.abs(o.t - p.start) <= 0.06 && (!best || Math.abs(o.t - p.start) < Math.abs(best.t - p.start))) best = o;
    }
    return best;
  });
}

/** Frames fully inside a note (window start after note start + 30 ms, end before note end - 30 ms). */
function inside(frames: AnalysedFrame[], p: PlannedNote): AnalysedFrame[] {
  return frames.filter((f) => f.t - 2048 / RATE >= p.start + 0.03 && f.t <= p.end - 0.03 && f.midi !== null);
}
/**
 * Clean-render detection over songs and frame phases. A phase delays the audio by that many samples,
 * so note starts fall elsewhere on the 800-sample frame grid (the app's frame grid is arbitrary).
 * Each planned note claims the first unused onset of its pitch within -30..+150 ms of its start.
 */
function sweep(songs: Song[], phases: number[], hop: number | number[] = 800) {
  let notes = 0;
  let onsetCount = 0;
  let missed = 0;
  let repeats = 0;
  let missedRepeats = 0;
  let extraSamePitchAsPrev = 0;
  let extraOther = 0;
  const lag: number[] = [];
  for (const s of songs) {
    const base = renderPerformance(s);
    const plan = plannedNotes(s);
    for (const d of phases) {
      const audio = new Float32Array(base.length + d);
      audio.set(base, d);
      const ev = trackOffline(runOffline(audio, RATE, hop))
        .filter((e): e is Onset => e.type === 'onset')
        .map((e) => ({ ...e, t: e.t - d / RATE }));
      notes += plan.length;
      onsetCount += ev.length;
      const used = new Set<number>();
      for (const n of plan) {
        const k = ev.findIndex((e, j) => !used.has(j) && e.midi === n.midi && e.t >= n.start - 0.03 && e.t <= n.start + 0.15);
        const repeat = plan[n.i - 1]?.midi === n.midi;
        if (repeat) repeats++;
        if (k < 0) {
          missed++;
          if (repeat) missedRepeats++;
        } else {
          used.add(k);
          lag.push((ev[k]!.t - n.start) * 1000);
        }
      }
      ev.forEach((e, j) => {
        if (used.has(j)) return;
        const cur = [...plan].reverse().find((n) => n.start <= e.t + 0.03);
        const prev = cur ? plan[cur.i - 1] : undefined;
        if (prev?.midi === e.midi) extraSamePitchAsPrev++;
        else extraOther++;
      });
    }
  }
  lag.sort((a, b) => a - b);
  const q = (p: number) => lag[Math.min(lag.length - 1, Math.floor(lag.length * p))] ?? NaN;
  return {
    notes,
    onsets: onsetCount,
    missed,
    repeats,
    missedRepeats,
    extraSamePitchAsPrev,
    extraOther,
    over30: lag.filter((x) => x > 30).length,
    lagP50: q(0.5),
    lagP95: q(0.95),
    lagMax: lag[lag.length - 1] ?? NaN,
  };
}
const sweepCache = new Map<string, ReturnType<typeof sweep>>();
/** sweep() over the whole library, cached so the sweep tests and the gap report share one run. */
function librarySweep(phases: number[]) {
  const key = phases.join('/');
  let r = sweepCache.get(key);
  if (!r) {
    r = sweep(LIBRARY, phases);
    sweepCache.set(key, r);
  }
  return r;
}
const sweepText = (r: ReturnType<typeof sweep>) =>
  `${r.onsets} onsets for ${r.notes} notes, ${r.missed} missed, ${r.extraSamePitchAsPrev + r.extraOther} extra (${r.extraSamePitchAsPrev} repeat the previous pitch), lag p50 ${r.lagP50.toFixed(0)} / p95 ${r.lagP95.toFixed(0)} / max ${r.lagMax.toFixed(0)} ms, ${r.over30} > 30 ms`;

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

describe('analyseFrame', () => {
  it('equals levelDb + yin + freqToWritten on the same buffer', () => {
    for (const freq of [523.25, 784, 1174.66]) {
      const buf = tone(freq, { harmonics: [1, 0.3, 0.15], amp: 0.3, noise: 0.01, seed: 3 });
      const f = analyseFrame(buf, RATE, 1.5);
      const r = yin(buf, RATE);
      expect(r).not.toBeNull();
      const w = freqToWritten(r!.freq);
      expect(f).toEqual({ t: 1.5, db: levelDb(buf, RATE), midi: w.midi, cents: w.cents, clarity: r!.clarity, masked: false });
    }
  });
  it('gates silence below SILENCE_DB to midi null', () => {
    const buf = tone(784, { amp: 10 ** ((SILENCE_DB - 10) / 20) });
    const f = analyseFrame(buf, RATE, 0);
    expect(f.midi).toBeNull();
    expect(f.clarity).toBe(0);
  });
});

describe('runOffline', () => {
  it('slides a 2048 window at the hop and stamps the time of the newest sample', () => {
    const audio = renderPerformance(song('jingle-bells'), {});
    const frames = runOffline(audio, RATE, 800);
    expect(frames[0]!.t).toBeCloseTo(2048 / RATE, 9);
    expect(frames[1]!.t - frames[0]!.t).toBeCloseTo(800 / RATE, 9);
    const k = 100;
    const end = 2048 + k * 800;
    expect(frames[k]).toEqual(analyseFrame(audio.subarray(end - 2048, end), RATE, end / RATE, undefined, undefined, undefined, 800));
  });
});

describe('virtual player through the app detector', () => {
  // The first three songs' note starts align with the 800-sample frame grid, so their onset lag stays
  // within 30 ms. jingle-bells (110 bpm) does not align: its lag reaches 34 ms, inside the measured
  // library maximum of 42 ms (see the onset-lag row of the gap report). The app's window is 250 ms.
  const oneToOne: [string, number][] = [
    ['nu-tandas-tusen-juleljus', 30],
    ['var-tupp-ar-dod', 30],
    ['ba-ba-vita-lamm', 30],
    ['jingle-bells', 45],
  ];
  for (const [id, maxMs] of oneToOne) {
    it(`clean ${id}: one onset per score note, right pitch, within ${maxMs} ms`, () => {
      const { onsets, plan } = perform(song(id));
      expect(onsets).toHaveLength(plan.length);
      onsets.forEach((o, i) => {
        expect(o.midi).toBe(plan[i]!.midi);
        expect(Math.abs(o.t - plan[i]!.start)).toBeLessThanOrEqual(maxMs / 1000);
      });
    });
  }

  it('centsOffset 40 reads as +40 ± 5 cents', () => {
    const { frames, plan } = perform(song('jingle-bells'), { centsOffset: 40 });
    const cents = plan.flatMap((p) => inside(frames, p).map((f) => f.cents));
    expect(Math.abs(mean(cents) - 40)).toBeLessThanOrEqual(5);
  });

  it('wrongAt makes that note onset at the wrong pitch', () => {
    const s = song('jingle-bells');
    const i = 5;
    const wrong = s.notes[i]!.midi + 2;
    const { onsets, plan } = perform(s, { wrongAt: { [i]: wrong } });
    expect(pair(plan, onsets)[i]?.midi).toBe(wrong);
  });

  it('mergeRepeats gives one onset for every pair of equal notes', () => {
    const s = song('jingle-bells');
    const { onsets, plan } = perform(s, { mergeRepeats: true });
    const firsts = plan.filter((p, k) => plan[k + 1]?.midi === p.midi && plan[k - 1]?.midi !== p.midi);
    expect(firsts.length).toBeGreaterThan(0);
    const paired = pair(plan, onsets);
    for (const p of firsts) {
      expect(paired[p.i]?.midi).toBe(p.midi);
      expect(paired[p.i + 1]).toBeUndefined();
    }
  });
});

describe('clean library sweep (24 songs)', () => {
  // A correctly played note must never be counted wrong: no extra onsets, no missed onsets, and
  // every tongued repeat (25 ms dip at -10 dB) detected. LOOP_SWEEP=1 adds three more frame phases.
  it('phase 0: 0 extra, 0 missed, every tongued repeat detected', () => {
    const r = librarySweep([0]);
    expect(r.repeats).toBeGreaterThan(0);
    expect({ extra: r.onsets - r.notes + r.missed, missed: r.missed, missedRepeats: r.missedRepeats }).toEqual({
      extra: 0,
      missed: 0,
      missedRepeats: 0,
    });
  }, 60_000);
  it.skipIf(!env?.LOOP_SWEEP)('phases 0/200/400/600: 0 extra, 0 missed, every tongued repeat detected', () => {
    const r = librarySweep([0, 200, 400, 600]);
    expect({ extra: r.onsets - r.notes + r.missed, missed: r.missed, missedRepeats: r.missedRepeats }).toEqual({
      extra: 0,
      missed: 0,
      missedRepeats: 0,
    });
  }, 120_000);
});

describe('tongued repeats at any frame phase', () => {
  // The app samples the analyser once per animation frame, at a phase the audio does not know. A 25 ms dip must
  // be seen wherever the frames fall, at 60 fps (800 samples), 45 fps and a phone's 30 fps (1600). Found 2026-12-03:
  // level over the last 10 ms only caught the dip when a frame ended inside it, ~90% per repeat, so the e2e
  // fixture song (9 repeats) stalled Practice in about half the runs. Before the fix, hop 1600 missed 974 repeats over
  // 40 phases; hop 800 passed only because a dip seen 83% through the 10 ms window still drops 6 dB.
  const songs = ['nu-tandas-tusen-juleljus', 'jingle-bells', 'ba-ba-vita-lamm'].map(song);
  for (const hop of [800, 1067, 1600]) {
    it(`hop ${hop}, 8 phases: every repeat detected, no extra onsets`, () => {
      const phases = Array.from({ length: 8 }, (_, i) => Math.round((i * hop) / 8));
      const r = sweep(songs, phases, hop);
      expect(r.repeats).toBeGreaterThan(0);
      expect({ missedRepeats: r.missedRepeats, missed: r.missed, extra: r.onsets - r.notes + r.missed }).toEqual({
        missedRepeats: 0,
        missed: 0,
        extra: 0,
      });
    }, 120_000);
  }
  // Dropped frames: e2e runs showed 1-2 gaps of 50-83 ms per run. Here every 7th frame comes 83 ms late.
  it('60 fps with a dropped-frame gap of 4000 samples every 7th frame, 8 phases: every repeat detected', () => {
    const phases = Array.from({ length: 8 }, (_, i) => i * 100);
    const r = sweep(songs, phases, [800, 800, 800, 800, 800, 800, 4000]);
    expect({ missedRepeats: r.missedRepeats, missed: r.missed, extra: r.onsets - r.notes + r.missed }).toEqual({
      missedRepeats: 0,
      missed: 0,
      extra: 0,
    });
  }, 120_000);
});

describe('gap report', () => {
  it('prints detected vs expected for each imperfection; no gap on clean', () => {
    const s = song('ba-ba-vita-lamm');
    const rows: { imperfection: string; expected: string; detected: string; gap: string }[] = [];
    const row = (imperfection: string, expected: string, detected: string, gap: string) =>
      rows.push({ imperfection, expected, detected, gap });

    // clean
    const clean = perform(s);
    const cp = pair(clean.plan, clean.onsets);
    const cleanHit = cp.filter((o, i) => o?.midi === clean.plan[i]!.midi).length;
    const cleanDt = cp.flatMap((o, i) => (o ? [Math.abs(o.t - clean.plan[i]!.start) * 1000] : []));
    const cleanFrames = clean.plan.flatMap((p) => inside(clean.frames, p));
    const cleanCents = cleanFrames.map((f) => f.cents);
    const cleanGap = clean.onsets.length - clean.plan.length;
    row(
      'clean',
      `${clean.plan.length} onsets, right pitch, |dt| <= 30 ms`,
      `${clean.onsets.length} onsets, ${cleanHit} right, max |dt| ${Math.max(...cleanDt).toFixed(0)} ms`,
      cleanGap === 0 && cleanHit === clean.plan.length ? 'none' : `${cleanGap} onsets`,
    );
    row(
      'clean (tone)',
      'cents ~ 0, sd ~ 0, clarity ~ 1',
      `cents ${mean(cleanCents).toFixed(1)}, sd ${sd(cleanCents).toFixed(1)}, clarity mean ${mean(cleanFrames.map((f) => f.clarity)).toFixed(3)} min ${Math.min(...cleanFrames.map((f) => f.clarity)).toFixed(3)}`,
      `${mean(cleanCents).toFixed(1)} cents`,
    );
    const attack = clean.plan.map((p) => {
      const f = clean.frames.find((x) => x.t >= p.start && x.midi === p.midi);
      return f ? f.clarity : 0;
    });
    row('clean (attack)', 'first pitched frame clarity >= 0.70', `min ${Math.min(...attack).toFixed(3)}, mean ${mean(attack).toFixed(3)}`, `${(Math.min(...attack) - 0.7).toFixed(3)} vs 0.70`);

    // clean, beyond the three songs above
    const jb = sweep([song('jingle-bells')], [0]);
    row('clean jingle-bells (110 bpm)', `${jb.notes} onsets, 0 extra, lag <= 30 ms`, sweepText(jb), `${jb.onsets - jb.notes} onsets`);
    const lib = librarySweep([0]);
    row(`clean library, ${LIBRARY.length} songs, phase 0`, `${lib.notes} onsets, 0 extra, lag <= 30 ms`, sweepText(lib), `${lib.onsets - lib.notes} onsets, ${lib.over30} late`);
    // LOOP_SWEEP=1 adds four frame phases over the whole library (about 40 s).
    if (env?.LOOP_SWEEP) {
      const all = librarySweep([0, 200, 400, 600]);
      row(`clean library, ${LIBRARY.length} songs, phases 0/200/400/600`, `${all.notes} onsets, 0 extra, lag <= 30 ms`, sweepText(all), `${all.onsets - all.notes} onsets, ${all.over30} late`);
    }

    // centsOffset
    const sharp = perform(s, { centsOffset: 40 });
    const sc = sharp.plan.flatMap((p) => inside(sharp.frames, p).map((f) => f.cents));
    row('centsOffset 40', 'cents ~ +40 (+-5)', `mean ${mean(sc).toFixed(1)}`, `${(mean(sc) - 40).toFixed(1)} cents`);

    // wobble
    const wob = perform(s, { wobbleCents: 30 });
    const wsd = mean(wob.plan.map((p) => sd(inside(wob.frames, p).map((f) => f.cents))));
    const wexp = 30 / Math.SQRT2;
    row('wobbleCents 30 @ 5 Hz', `per-note cents sd ~ ${wexp.toFixed(1)}`, `sd ${wsd.toFixed(1)}`, `${(wsd - wexp).toFixed(1)} cents`);

    // breath noise
    const br = perform(s, { breathNoise: 0.3 });
    const bf = br.plan.flatMap((p) => inside(br.frames, p));
    const bpair = pair(br.plan, br.onsets);
    const bhit = bpair.filter((o, i) => o?.midi === br.plan[i]!.midi).length;
    row(
      'breathNoise 0.3',
      `${br.plan.length} onsets, clarity < clean`,
      `${br.onsets.length} onsets, ${bhit} right, clarity mean ${mean(bf.map((f) => f.clarity)).toFixed(3)} min ${Math.min(...bf.map((f) => f.clarity)).toFixed(3)}`,
      `${br.onsets.length - br.plan.length} onsets`,
    );

    // squeak
    const sq = 4;
    const sqr = perform(s, { squeakAt: [sq] });
    const sqp = sqr.plan[sq]!;
    const sqFrames = sqr.frames.filter((f) => f.t >= sqp.start && f.t <= sqp.start + 0.12);
    const up = sqFrames.filter((f) => f.midi === sqp.midi + 12).length;
    const extra = sqr.onsets.filter((o) => o.midi === sqp.midi + 12).length;
    row(
      `squeakAt [${sq}] (+12 for 80 ms)`,
      'frames at +12 in the first 80 ms; no +12 onset',
      `${up} frames at +12, ${extra} onsets at +12, ${sqr.onsets.length} onsets total`,
      up > 0 && extra === 0 ? 'none' : `${up} frames, ${extra} onsets`,
    );

    // wrong note
    const wi = 5;
    const wm = s.notes[wi]!.midi + 2;
    const wr = perform(s, { wrongAt: { [wi]: wm } });
    const wo = pair(wr.plan, wr.onsets)[wi];
    row(`wrongAt {${wi}: +2}`, `onset midi ${wm}`, `onset midi ${wo?.midi ?? 'none'}`, wo?.midi === wm ? 'none' : 'missed');

    // merged repeats
    const mr = perform(s, { mergeRepeats: true });
    const reps = mr.plan.filter((p, k) => k > 0 && mr.plan[k - 1]!.midi === p.midi).length;
    row(
      'mergeRepeats',
      `1 onset for 2 equal notes: ${mr.plan.length - reps} onsets`,
      `${mr.onsets.length} onsets`,
      `${mr.onsets.length - (mr.plan.length - reps)} onsets`,
    );

    // late
    const late = perform(s, { lateMs: 100 });
    const lp = pair(late.plan, late.onsets);
    const ldt = lp.flatMap((o, i) => (o ? [(o.t - (late.plan[i]!.start - 0.1)) * 1000] : []));
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? NaN;
    const lmed = median(ldt);
    const cmed = median(cp.flatMap((o, i) => (o ? [(o.t - clean.plan[i]!.start) * 1000] : [])));
    row(
      'lateMs 100',
      `median dt vs score = clean median (${cmed.toFixed(0)} ms) + 100 ms`,
      `median ${lmed.toFixed(0)} ms (${ldt.length}/${late.plan.length} paired)`,
      `${(lmed - cmed - 100).toFixed(0)} ms`,
    );

    // jitter
    const jit = perform(s, { jitterMs: 40, seed: 7 });
    const jp = pair(jit.plan, jit.onsets);
    const jdt = jp.flatMap((o, i) => (o ? [Math.abs(o.t - jit.plan[i]!.start) * 1000] : []));
    const jmissed = jp.filter((o, i) => o?.midi !== jit.plan[i]!.midi).length;
    const jextra = jit.onsets.length - (jit.plan.length - jmissed);
    row(
      'jitterMs 40',
      `${jit.plan.length} onsets, 0 extra, 0 missed, |dt vs played| <= 30 ms`,
      `${jit.onsets.length} onsets, ${jextra} extra, ${jmissed} missed, max |dt| ${Math.max(...jdt).toFixed(0)} ms`,
      `${jextra} extra, ${jmissed} missed`,
    );

    // tempo
    const fast = perform(s, { tempo: 1.5 });
    const fhit = pair(fast.plan, fast.onsets).filter((o, i) => o?.midi === fast.plan[i]!.midi).length;
    row('tempo 1.5', `${fast.plan.length} onsets`, `${fast.onsets.length} onsets, ${fhit} right`, `${fast.onsets.length - fast.plan.length} onsets`);

    console.log(
      ['| imperfection | expected | detected | gap |', '|---|---|---|---|']
        .concat(rows.map((r) => `| ${r.imperfection} | ${r.expected} | ${r.detected} | ${r.gap} |`))
        .join('\n'),
    );

    expect(rows[0]!.gap).toBe('none');
    expect(Math.abs(mean(cleanCents))).toBeLessThanOrEqual(5);
    expect(Math.abs(mean(sc) - 40)).toBeLessThanOrEqual(5);
    expect(wo?.midi).toBe(wm);
    expect(lib.missed).toBe(0);
  }, 120_000);
});
