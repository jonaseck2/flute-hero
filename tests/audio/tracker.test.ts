import { describe, it, expect } from 'vitest';
import { NoteTracker, type Frame, type TrackEvent } from '../../src/audio/tracker';

type Seg = { ms: number; midi: number | null; db: number | [number, number] };

function run(spec: Seg[], tracker = new NoteTracker()): TrackEvent[] {
  const events: TrackEvent[] = [];
  let t = 0;
  for (const seg of spec) {
    const n = Math.round(seg.ms / 10);
    for (let i = 0; i < n; i++) {
      const db = Array.isArray(seg.db) ? seg.db[0] + ((seg.db[1] - seg.db[0]) * i) / n : seg.db;
      const f: Frame = { t: t / 1000, db, midi: seg.midi, cents: 0 };
      events.push(...tracker.push(f));
      t += 10;
    }
  }
  return events;
}
const onsets = (e: TrackEvent[]) => e.filter((x) => x.type === 'onset');

describe('NoteTracker', () => {
  it('onset after 80 ms', () => {
    const e = run([{ ms: 100, midi: 67, db: -20 }]);
    expect(onsets(e)).toEqual([{ type: 'onset', t: 0, midi: 67 }]);
    expect(run([{ ms: 70, midi: 67, db: -20 }])).toEqual([]);
  });
  it('single-frame flip ignored', () => {
    const e = run([
      { ms: 150, midi: 67, db: -20 },
      { ms: 10, midi: 69, db: -20 },
      { ms: 140, midi: 67, db: -20 },
    ]);
    expect(onsets(e)).toHaveLength(1);
  });
  it('tongued repeat', () => {
    const e = run([
      { ms: 200, midi: 67, db: -20 },
      { ms: 40, midi: 67, db: -28 },
      { ms: 200, midi: 67, db: -20 },
    ]);
    const o = onsets(e);
    expect(o).toHaveLength(2);
    expect(o.every((x) => x.type === 'onset' && x.midi === 67)).toBe(true);
    expect(o[1]).toEqual({ type: 'onset', t: 0.24, midi: 67 });
  });
  it('tongued repeat whose dip is below the gate and unpitched', () => {
    const e = run([
      { ms: 200, midi: 67, db: -20 },
      { ms: 40, midi: null, db: -55 },
      { ms: 200, midi: 67, db: -20 },
    ]);
    expect(e.map((x) => x.type)).toEqual(['onset', 'onset']);
    expect(onsets(e).every((x) => x.type === 'onset' && x.midi === 67)).toBe(true);
    expect(onsets(e)[1]).toEqual({ type: 'onset', t: 0.24, midi: 67 });
  });
  it('tongued repeat on a decaying note', () => {
    const e = run([
      { ms: 600, midi: 67, db: [-20, -26] },
      { ms: 40, midi: 67, db: -34 },
      { ms: 200, midi: 67, db: -27 },
    ]);
    expect(onsets(e)).toHaveLength(2);
    expect(e.some((x) => x.type === 'release')).toBe(false);
  });
  it('articulation gap before a new pitch is not a repeat of the old pitch', () => {
    // 15 ms gap, then one frame that still reads the old pitch (YIN window lag), then the new note.
    const e = run([
      { ms: 200, midi: 67, db: -20 },
      { ms: 20, midi: null, db: -60 },
      { ms: 10, midi: 67, db: -20 },
      { ms: 200, midi: 69, db: -20 },
    ]);
    expect(onsets(e)).toEqual([
      { type: 'onset', t: 0, midi: 67 },
      { type: 'onset', t: 0.23, midi: 69 },
    ]);
  });
  it('a repeat fires only after the same pitch is held for 80 ms, backdated to the rise', () => {
    const e = run([
      { ms: 200, midi: 67, db: -20 },
      { ms: 40, midi: 67, db: -28 },
      { ms: 70, midi: 67, db: -20 },
    ]);
    expect(onsets(e)).toHaveLength(1);
    const e2 = run([
      { ms: 200, midi: 67, db: -20 },
      { ms: 40, midi: 67, db: -28 },
      { ms: 90, midi: 67, db: -20 },
    ]);
    expect(onsets(e2)[1]).toEqual({ type: 'onset', t: 0.24, midi: 67 });
  });
  it('slow fade is not a repeat', () => {
    const e = run([{ ms: 500, midi: 67, db: [-20, -30] }]);
    expect(onsets(e)).toHaveLength(1);
  });
  it('silence releases', () => {
    const e = run([
      { ms: 200, midi: 67, db: -20 },
      { ms: 100, midi: 67, db: -60 },
    ]);
    expect(e.map((x) => x.type)).toEqual(['onset', 'release']);
    expect(e[1]).toEqual({ type: 'release', t: 0.27 });
  });
  it('out of range ignored', () => {
    const e = run([
      { ms: 300, midi: 55, db: -20 },
      { ms: 300, midi: 90, db: -20 },
    ]);
    expect(e).toEqual([]);
  });

  it('range option: alto range [65, 91] accepts 90 and ignores 64', () => {
    const e = run(
      [
        { ms: 300, midi: 64, db: -20 },
        { ms: 300, midi: 90, db: -20 },
      ],
      new NoteTracker({ range: [65, 91] }),
    );
    expect(e.filter((x) => x.type === 'onset').map((x) => (x as { midi: number }).midi)).toEqual([90]);
  });
});

describe('NoteTracker masking', () => {
  type MSeg = Seg & { masked?: boolean };
  function runM(spec: MSeg[]): TrackEvent[] {
    const tracker = new NoteTracker();
    const events: TrackEvent[] = [];
    let t = 0;
    for (const seg of spec) {
      for (let i = 0; i < Math.round(seg.ms / 10); i++) {
        const db = Array.isArray(seg.db) ? seg.db[0] : seg.db;
        events.push(...tracker.push({ t: t / 1000, db, midi: seg.midi, cents: 0, masked: seg.masked }));
        t += 10;
      }
    }
    return events;
  }
  // Level dips 8 dB for 40 ms, then a spike frame (drum) while the pitch stays at 67.
  const spike = (masked: boolean): MSeg[] => [
    { ms: 200, midi: 67, db: -20 },
    { ms: 40, midi: 67, db: -28 },
    { ms: 30, midi: 67, db: -20, masked },
    { ms: 200, midi: 67, db: -28 },
  ];
  it('unmasked dip-and-rise gives the extra repeat', () => {
    expect(onsets(runM(spike(false))).length).toBeGreaterThan(1);
  });
  it('a level spike on masked frames gives no repeat', () => {
    expect(onsets(runM(spike(true)))).toHaveLength(1);
  });
  it('a pitch change confined to masked frames gives no onset', () => {
    const e = runM([
      { ms: 200, midi: 67, db: -20 },
      { ms: 150, midi: 69, db: -20, masked: true },
      { ms: 200, midi: 67, db: -20 },
    ]);
    expect(onsets(e)).toHaveLength(1);
    expect(e.some((x) => x.type === 'release')).toBe(false);
  });
  it('a masked frame after an ending push hands no ended frames again', () => {
    const tracker = new NoteTracker();
    let t = 0;
    const push = (midi: number | null, db: number, masked = false) => { tracker.push({ t, db, midi, cents: 0, masked }); t += 0.01; };
    for (let i = 0; i < 20; i++) push(67, -20);
    let ended = 0;
    for (let i = 0; i < 20 && ended === 0; i++) { push(69, -20); ended = tracker.endedFrames().length; }
    expect(ended).toBeGreaterThan(0);
    push(69, -20, true);
    expect(tracker.endedFrames()).toHaveLength(0);
  });
});
