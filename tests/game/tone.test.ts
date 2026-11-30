import { describe, expect, it } from 'vitest';
import type { AnalysedFrame } from '../../src/audio/analyse';
import { SILENCE_DB } from '../../src/audio/pitch';
import { NoteTracker } from '../../src/audio/tracker';
import { PlayAlong } from '../../src/game/playalong';
import { isClean, toneOf, toneTip, type ToneSample } from '../../src/game/tone';
import { TONE } from '../../src/game/toneConfig';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';
import { runOffline } from '../helpers/offline';
import { LEAD_S, renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';

const RATE = 48000;
const song = (id: string): Song => {
  const s = LIBRARY.find((x) => x.id === id);
  if (!s) throw new Error(`no song ${id}`);
  return s;
};
const SONGS = ['ba-ba-vita-lamm', 'jingle-bells', 'nu-tandas-tusen-juleljus'].map(song);

/** Renders, analyses and tracks a performance as the app does; one ToneSample per ended note. */
const memo = new Map<string, ToneSample[]>();
function samples(s: Song, opts: PerformanceOpts = {}, delay = 0): ToneSample[] {
  const key = `${s.id} ${JSON.stringify(opts)} ${delay}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const out = analyse(s, opts, delay);
  memo.set(key, out);
  return out;
}
function analyse(s: Song, opts: PerformanceOpts, delay: number): ToneSample[] {
  const base = renderPerformance(s, opts);
  const audio = new Float32Array(base.length + delay);
  audio.set(base, delay);
  const frames = runOffline(audio, RATE);
  const tracker = new NoteTracker();
  const out: ToneSample[] = [];
  for (const f of frames) {
    tracker.push(f);
    const ended = tracker.endedFrames();
    if (ended.length > 0) out.push(toneOf(ended));
  }
  return out;
}

const f = (t: number, midi: number | null, cents = 0, clarity = 0.95, db = -20): AnalysedFrame => ({ t, db, midi, cents, clarity });
const hop = 800 / RATE;

describe('NoteTracker.heldFrames', () => {
  it('collects the held note with clarity, resets on onset and hands the ended note over', () => {
    const tr = new NoteTracker();
    let t = 0;
    for (let k = 0; k < 10; k++) tr.push(f((t += hop), 72, 3, 0.9));
    expect(tr.current()).toBe(72);
    expect(tr.heldFrames().length).toBe(10);
    expect(tr.heldFrames().every((x) => x.midi === 72 && x.clarity === 0.9)).toBe(true);
    // A squeak (+12) then the next note: the squeak frames belong to the next note's attack.
    for (let k = 0; k < 3; k++) tr.push(f((t += hop), 86, 0, 0.6));
    // 3 squeak frames + 2 frames of 74 pass 80 ms after the last 72 frame: a release, then the onset.
    let endedAtOnset: AnalysedFrame[] = [];
    for (let k = 0; k < 8; k++) {
      tr.push(f((t += hop), 74, -5, 0.97));
      if (tr.endedFrames().length > 0) endedAtOnset = tr.endedFrames();
    }
    expect(tr.current()).toBe(74);
    expect(endedAtOnset.length).toBe(10);
    expect(endedAtOnset.every((x) => x.midi === 72)).toBe(true);
    const held = tr.heldFrames();
    expect(held.filter((x) => x.midi === 86).length).toBe(3);
    expect(held.filter((x) => x.midi === 74).length).toBe(8);
  });

  it('a tongued repeat starts a new held note at the rise', () => {
    const tr = new NoteTracker();
    let t = 0;
    for (let k = 0; k < 10; k++) tr.push(f((t += hop), 72, 0, 0.9, -20));
    tr.push(f((t += hop), 72, 0, 0.9, -35));
    const rise = (t += hop);
    tr.push(f(rise, 72, 0, 0.9, -20));
    let ended: AnalysedFrame[] = [];
    for (let k = 0; k < 8; k++) {
      const ev = tr.push(f((t += hop), 72, 0, 0.9, -20));
      if (ev.some((e) => e.type === 'onset')) ended = tr.endedFrames();
    }
    expect(ended.length).toBe(11);
    expect(tr.heldFrames()[0]!.t).toBe(rise);
  });

  it('a release hands the note over without the trailing silence', () => {
    const tr = new NoteTracker();
    let t = 0;
    for (let k = 0; k < 10; k++) tr.push(f((t += hop), 72));
    let ended: AnalysedFrame[] = [];
    for (let k = 0; k < 10; k++) {
      const ev = tr.push(f((t += hop), null, 0, 0, -80));
      if (ev.some((e) => e.type === 'release')) ended = tr.endedFrames();
    }
    expect(ended.length).toBe(10);
    expect(tr.heldFrames()).toEqual([]);
  });
});

describe('isClean and toneTip', () => {
  const ok: ToneSample = { midi: 72, cents: 0, wobble: 0, clarity: 0.99, attack: 0.99, squeak: false };
  it('cut-offs are inclusive', () => {
    expect(isClean(ok)).toBe(true);
    expect(isClean({ ...ok, cents: TONE.cents })).toBe(true);
    expect(isClean({ ...ok, cents: -TONE.cents - 0.1 })).toBe(false);
    expect(isClean({ ...ok, wobble: TONE.wobble + 0.1 })).toBe(false);
    expect(isClean({ ...ok, squeak: true })).toBe(false);
    expect(isClean({ ...ok, attack: TONE.attack - 0.001 })).toBe(false);
  });
  it('picks the most frequent problem; null when all clean', () => {
    expect(toneTip([ok, ok])).toBeNull();
    expect(toneTip([{ ...ok, cents: 40 }, { ...ok, cents: 40 }, { ...ok, cents: -40 }])).toBe('lessAir');
    expect(toneTip([{ ...ok, squeak: true }, ok])).toBe('softer');
  });
  it('a tip needs at least 15 % of the notes: 1 unclean note in 20 gives null, 3 in 20 gives a tip', () => {
    const run = (bad: number) => Array.from({ length: 20 }, (_, i) => (i < bad ? { ...ok, cents: 40 } : ok));
    expect(toneTip(run(1))).toBeNull();
    expect(toneTip(run(2))).toBeNull();
    expect(toneTip(run(3))).toBe('lessAir');
  });
  it('a note with two imperfections counts for both; the more frequent problem wins, ORDER breaks ties', () => {
    const both = { ...ok, cents: 40, wobble: 30 };
    // lessAir 3, steady 3 + 2 more: steady is the more frequent.
    expect(toneTip([both, both, both, { ...ok, wobble: 30 }, { ...ok, wobble: 30 }])).toBe('steady');
    // Equal counts: the earlier entry of ORDER (lessAir before steady).
    expect(toneTip([both, both])).toBe('lessAir');
  });
  it('toneOf([]) is a neutral sample flagged empty that is clean and not counted', () => {
    const e = toneOf([]);
    expect(e.empty).toBe(true);
    expect(isClean(e)).toBe(true);
    expect(toneTip([e, e, { ...ok, cents: 40 }, { ...ok, cents: 40 }])).toBe('lessAir');
    expect(toneTip([e, e, e])).toBeNull();
  });
});

// Closed loop: virtual player -> runOffline (analyseFrame) -> NoteTracker -> toneOf, on 3 songs.
describe('tone through the app detector', () => {
  for (const s of SONGS) {
    it(`clean ${s.id}: 100 % clean, no tip`, () => {
      const xs = samples(s);
      expect(xs.length).toBeGreaterThan(10);
      expect(xs.filter((x) => !isClean(x))).toEqual([]);
      expect(toneTip(xs)).toBeNull();
    });
  }
  const cases: [string, PerformanceOpts, ReturnType<typeof toneTip>][] = [
    ['centsOffset +40', { centsOffset: 40 }, 'lessAir'],
    ['centsOffset -40', { centsOffset: -40 }, 'moreAir'],
    ['wobbleCents 30', { wobbleCents: 30 }, 'steady'],
    // breathNoise 0.4 cannot be the case: from 0.4 up YIN finds no pitch, so no note is detected at
    // all (see the sweep table). Measured clarity: 0.3 -> 0.909..0.92, clean -> >= 0.991, cut-off 0.95.
    ['breathNoise 0.3', { breathNoise: 0.3 }, 'cover'],
    // A hissy first 50 ms (noise RMS = tone RMS) leaves 93.6 % of notes with no pitched attack frame.
    ['attackNoise 1', { attackNoise: 1 }, 'softStart'],
  ];
  for (const [name, opts, tip] of cases) {
    for (const s of SONGS) {
      it(`${name} on ${s.id} -> ${tip}`, () => expect(toneTip(samples(s, opts))).toBe(tip));
    }
  }
  for (const s of SONGS) {
    it(`squeak on every 3rd note of ${s.id} -> softer`, () => {
      const squeakAt = s.notes.map((_, i) => i).filter((i) => i % 3 === 0);
      const xs = samples(s, { squeakAt });
      expect(xs.filter((x) => x.squeak).length).toBeGreaterThanOrEqual(squeakAt.length - 1);
      expect(toneTip(xs)).toBe('softer');
    });
  }
});

describe('tone never leaks into scoring (Review Focus 3)', () => {
  function run(s: Song, opts: PerformanceOpts) {
    const frames = runOffline(renderPerformance(s, opts), RATE);
    const tracker = new NoteTracker();
    const pa = new PlayAlong(s, 1);
    for (const fr of frames) {
      for (const e of tracker.push(fr)) pa.onEvent(e, e.t - LEAD_S);
      pa.tick(fr.t - LEAD_S);
    }
    return pa.summary();
  }
  for (const s of SONGS) {
    it(`${s.id}: +40 cents gives the same grades and stars as clean`, () => {
      const clean = run(s, {});
      const sharp = run(s, { centsOffset: 40 });
      expect(clean.grades.every((g) => g !== null)).toBe(true);
      expect(sharp.grades).toEqual(clean.grades);
      expect(sharp.stars).toBe(clean.stars);
      expect(sharp.firstTry).toBe(clean.firstTry);
    });
  }
});

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;

describe('tone sweep', () => {
  // Measured metric vs imperfection level on the 3 songs at frame phase 0. The cut-offs in
  // toneConfig.ts come from this table (copied there and into the recorder-audio skill).
  it('prints metric vs level; clean is 100 % clean and every designed imperfection is caught', () => {
    const levels: [keyof PerformanceOpts, number[]][] = [
      ['centsOffset', [0, 10, 20, 25, 30, 40, -40]], // 0 doubles as the clean row
      ['wobbleCents', [0, 10, 15, 20, 30, 40]],
      ['breathNoise', [0, 0.1, 0.2, 0.25, 0.3, 0.35, 0.4, 0.6]],
      ['attackNoise', [0, 0.25, 0.5, 1, 2]],
    ];
    const metric: Record<string, keyof ToneSample> = { centsOffset: 'cents', wobbleCents: 'wobble', breathNoise: 'clarity', attackNoise: 'attack' };
    const lines = ['| imperfection | level | notes | metric min / mean / max | unclean | tip |', '|---|---|---|---|---|---|'];
    const result = new Map<string, { unclean: number; tip: string | null; notes: number }>();
    for (const [k, ls] of levels) {
      for (const l of ls) {
        const per = SONGS.map((s) => samples(s, { [k]: l }));
        const xs = per.flat();
        const m = metric[k]!;
        const v = xs.map((x) => x[m] as number);
        const unclean = xs.filter((x) => !isClean(x)).length / (xs.length || 1);
        const tips = [...new Set(per.map((p) => String(toneTip(p))))].join('/');
        result.set(`${k} ${l}`, { unclean, tip: tips, notes: xs.length });
        const stat = xs.length ? `${m} ${Math.min(...v).toFixed(3)} / ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(3)} / ${Math.max(...v).toFixed(3)}` : 'no pitch, no note';
        lines.push(`| ${k} | ${l} | ${xs.length} | ${stat} | ${(unclean * 100).toFixed(1)} % | ${tips} |`);
      }
    }
    // Squeak: every 3rd note +12 for its first 80 ms; measured as notes flagged / notes squeaked.
    for (const every of [0, 3]) {
      const per = SONGS.map((s) => samples(s, every ? { squeakAt: s.notes.map((_, i) => i).filter((i) => i % every === 0) } : {}));
      const xs = per.flat();
      const planned = every ? SONGS.reduce((n, s) => n + Math.ceil(s.notes.length / every), 0) : 0;
      lines.push(`| squeakAt | ${every ? `every ${every}rd note (${planned})` : 'none'} | ${xs.length} | squeak flagged ${xs.filter((x) => x.squeak).length} | ${((100 * xs.filter((x) => !isClean(x)).length) / xs.length).toFixed(1)} % | ${[...new Set(per.map((p) => String(toneTip(p))))].join('/')} |`);
    }
    console.log(lines.join('\n'));
    const at = (k: string) => result.get(k)!;
    expect(at('centsOffset 0').unclean).toBe(0);
    expect(at('centsOffset 30').unclean).toBe(1);
    expect(at('wobbleCents 15').unclean).toBe(0);
    expect(at('wobbleCents 20').unclean).toBe(1);
    expect(at('breathNoise 0.2').unclean).toBe(0);
    expect(at('breathNoise 0.25').unclean).toBe(0); // cut-off 0.93 sits below the 0.25 minimum 0.935
    expect(at('breathNoise 0.3').unclean).toBe(1);
    expect(at('breathNoise 0.4').notes).toBe(0);
    expect(at('attackNoise 0.25').unclean).toBe(0);
    expect(at('attackNoise 1').unclean).toBeGreaterThan(0.8);
  }, 300_000);

  // LOOP_SWEEP=1: the whole library at frame phases 0/200/400/600 samples (measured: 0 of 5964 unclean).
  it.skipIf(!env?.LOOP_SWEEP)('clean library at 4 frame phases is 100 % clean', () => {
    const bad = LIBRARY.flatMap((s) => [0, 200, 400, 600].flatMap((d) => samples(s, {}, d).filter((x) => !isClean(x))));
    expect(bad).toEqual([]);
  }, 300_000);
});

describe('toneOf squeak', () => {
  const run = (octaveFrames: number): ToneSample => {
    const fr: AnalysedFrame[] = [];
    let t = 0;
    for (let k = 0; k < octaveFrames; k++) fr.push(f((t += hop), 86, 0, 0.6));
    for (let k = 0; k < 20; k++) fr.push(f((t += hop), 74, 0, 0.99));
    return toneOf(fr);
  };
  it('a single octave frame is not a squeak, two are', () => {
    expect(run(1).squeak).toBe(false);
    expect(run(2).squeak).toBe(true);
    expect(run(5).squeak).toBe(true);
  });
});

describe('attack cut-off across articulation gaps', () => {
  // Measured (3 songs x phases 0/200/400/600): clean attack min 0.331 at gap 15, 0.652 at 30/45/60.
  // The cut-off keeps a margin of at least 0.1 below that.
  for (const gapMs of [15, 30, 45, 60]) {
    it(`clean at gap ${gapMs} ms, frame phases 0/200/400/600, stays 100 % clean with attack margin >= 0.1`, () => {
      const xs = SONGS.flatMap((s) => [0, 200, 400, 600].flatMap((d) => samples(s, { gapMs }, d)));
      expect(xs.filter((x) => !isClean(x))).toEqual([]);
      expect(Math.min(...xs.map((x) => x.attack))).toBeGreaterThanOrEqual(TONE.attack + 0.1);
      expect(Math.min(...xs.map((x) => x.clarity))).toBeGreaterThanOrEqual(TONE.clarity + 0.02);
    }, 120_000);
  }
  it('softStart still fires at attackNoise 1 with a 45 ms gap', () => {
    for (const s of SONGS) expect(toneTip(samples(s, { attackNoise: 1, gapMs: 45 }))).toBe('softStart');
  });
});

describe('toneOf attack', () => {
  it('counts frames without the held pitch as 0 from the first frame above the silence gate', () => {
    const fr = [f(0, null, 0, 0, SILENCE_DB - 10), f(hop, null, 0, 0), f(2 * hop, null, 0, 0), f(3 * hop, 72, 0, 0.99)];
    for (let k = 4; k < 20; k++) fr.push(f(k * hop, 72, 0, 0.99));
    expect(toneOf(fr).attack).toBeCloseTo(0.99 / 3, 6);
  });
});
